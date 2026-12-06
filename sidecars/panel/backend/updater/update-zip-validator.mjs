import { inflateRawSync } from 'node:zlib';

export const ZIP_UPDATE_LIMITS = Object.freeze({
  maxArchiveBytes: 100 * 1024 * 1024,
  maxEntries: 5000,
  maxUncompressedBytes: 300 * 1024 * 1024,
  maxEntryUncompressedBytes: 100 * 1024 * 1024,
  maxCompressionRatio: 100,
});

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;

function fail(message) {
  throw new Error(`Unsafe update ZIP: ${message}`);
}

const CRC32_TABLE = Uint32Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit += 1) {
    crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return crc >>> 0;
});

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = (crc >>> 8) ^ CRC32_TABLE[(crc ^ byte) & 0xff];
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function findEndRecord(buffer) {
  const min = Math.max(0, buffer.length - 22 - 0xffff);
  for (let offset = buffer.length - 22; offset >= min; offset -= 1) {
    if (buffer.readUInt32LE(offset) !== EOCD_SIGNATURE) continue;
    const commentLength = buffer.readUInt16LE(offset + 20);
    if (offset + 22 + commentLength === buffer.length) return offset;
  }
  fail('end-of-central-directory record is missing or malformed');
}

function safeEntryPath(rawName) {
  if (!rawName || rawName.length > 4096 || rawName.includes('\0')) fail('empty, oversized, or NUL-containing entry path');
  const name = rawName.replace(/\\/g, '/');
  if (name.startsWith('/') || /^[a-zA-Z]:/.test(name) || name.startsWith('//')) {
    fail(`absolute entry path rejected: ${rawName}`);
  }
  const parts = name.split('/');
  const segments = name.endsWith('/') ? parts.slice(0, -1) : parts;
  if (segments.some((part) => {
    const deviceName = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(part.split('.')[0]);
    return !part || part.endsWith('.') || part.endsWith(' ') || deviceName;
  })) {
    fail(`Windows-ambiguous entry path rejected: ${rawName}`);
  }
  if (parts.some((part) => part === '..' || part === '.' || part.includes(':'))) {
    fail(`traversal or alternate-stream path rejected: ${rawName}`);
  }
  if (parts.some((part) => /[\x00-\x1f\x7f]/.test(part))) {
    fail(`control character in entry path: ${rawName}`);
  }
  return name.endsWith('/') ? name.slice(0, -1) : name;
}
/**
 * Validate every central-directory record and decompress each payload under hard
 * limits before handing the archive to a platform extractor.
 */
export function validateUpdateZip(buffer, limits = ZIP_UPDATE_LIMITS) {
  if (!Buffer.isBuffer(buffer)) throw new TypeError('ZIP input must be a Buffer');
  const config = { ...ZIP_UPDATE_LIMITS, ...limits };
  if (buffer.length < 22 || buffer.length > config.maxArchiveBytes) {
    fail('compressed archive size is outside the permitted range');
  }

  const eocd = findEndRecord(buffer);
  const disk = buffer.readUInt16LE(eocd + 4);
  const centralDisk = buffer.readUInt16LE(eocd + 6);
  const diskEntries = buffer.readUInt16LE(eocd + 8);
  const totalEntries = buffer.readUInt16LE(eocd + 10);
  const centralSize = buffer.readUInt32LE(eocd + 12);
  const centralOffset = buffer.readUInt32LE(eocd + 16);
  if (disk || centralDisk || diskEntries !== totalEntries) fail('multi-disk ZIP is not supported');
  if (totalEntries === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff) {
    fail('ZIP64 archives are not supported');
  }
  if (totalEntries > config.maxEntries) fail('entry count limit exceeded');
  if (centralOffset + centralSize !== eocd) fail('central directory bounds are invalid');

  let cursor = centralOffset;
  let totalUncompressed = 0;
  const seenPaths = new Map();
  const entries = [];
  const localRanges = [];
  for (let index = 0; index < totalEntries; index += 1) {
    if (cursor + 46 > eocd || buffer.readUInt32LE(cursor) !== CENTRAL_SIGNATURE) {
      fail('central directory entry is truncated or invalid');
    }
    const madeBy = buffer.readUInt16LE(cursor + 4);
    const flags = buffer.readUInt16LE(cursor + 8);
    const method = buffer.readUInt16LE(cursor + 10);
    const expectedCrc = buffer.readUInt32LE(cursor + 16);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const diskStart = buffer.readUInt16LE(cursor + 34);
    const externalAttrs = buffer.readUInt32LE(cursor + 38);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const recordEnd = cursor + 46 + nameLength + extraLength + commentLength;
    if (recordEnd > eocd || diskStart !== 0) fail('invalid central directory bounds');
    if (extraLength !== 0 || commentLength !== 0) fail('ZIP extra fields and per-entry comments are not allowed');
    if (flags & 0x0001) fail('encrypted ZIP entries are not allowed');
    if (flags & ~0x0800) fail('unsupported ZIP general-purpose flags');
    if (method !== 0 && method !== 8) fail('unsupported ZIP compression method');
    if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff || localOffset === 0xffffffff) {
      fail('ZIP64 entry is not supported');
    }

    const nameBytes = buffer.subarray(cursor + 46, cursor + 46 + nameLength);
    const rawName = nameBytes.toString('utf8');
    if (!Buffer.from(rawName, 'utf8').equals(nameBytes)) fail('entry path is not valid UTF-8');
    const entryPath = safeEntryPath(rawName);
    const pathKey = entryPath.toLocaleLowerCase('en-US');
    const isDirectoryEntry = rawName.endsWith('/');
    const pathParts = pathKey.split('/');
    for (let depth = 1; depth < pathParts.length; depth += 1) {
      const ancestor = pathParts.slice(0, depth).join('/');
      if (seenPaths.get(ancestor) === false) fail(`file/directory path collision: ${rawName}`);
    }
    if (seenPaths.has(pathKey)) fail(`duplicate or case-colliding path: ${rawName}`);
    if (!isDirectoryEntry) {
      for (const existingPath of seenPaths.keys()) {
        if (existingPath.startsWith(`${pathKey}/`)) fail(`file/directory path collision: ${rawName}`);
      }
    }
    seenPaths.set(pathKey, isDirectoryEntry);

    const hostSystem = madeBy >>> 8;
    const unixMode = (externalAttrs >>> 16) & 0xffff;
    const fileType = unixMode & 0o170000;
    const dosAttributes = externalAttrs & 0xffff;
    if (hostSystem === 3 && fileType === 0o120000) fail(`symbolic link entry rejected: ${rawName}`);
    if (hostSystem === 3 && fileType !== 0 && fileType !== 0o100000 && fileType !== 0o040000) {
      fail(`special filesystem entry rejected: ${rawName}`);
    }
    if (hostSystem === 3 && fileType === 0o040000 && !rawName.endsWith('/')) {
      fail(`directory entry is missing its trailing slash: ${rawName}`);
    }
    if (hostSystem === 3 && fileType === 0o100000 && rawName.endsWith('/')) {
      fail(`regular file has a directory path: ${rawName}`);
    }
    if (dosAttributes & 0x0400) fail(`Windows reparse-point entry rejected: ${rawName}`);
    if (localOffset + 30 > centralOffset || buffer.readUInt32LE(localOffset) !== LOCAL_SIGNATURE) {
      fail('local file header is missing or invalid');
    }
    const localFlags = buffer.readUInt16LE(localOffset + 6);
    const localMethod = buffer.readUInt16LE(localOffset + 8);
    const localCrc = buffer.readUInt32LE(localOffset + 14);
    const localCompressedSize = buffer.readUInt32LE(localOffset + 18);
    const localUncompressedSize = buffer.readUInt32LE(localOffset + 22);
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    if (localExtraLength !== 0) fail('ZIP local extra fields are not allowed');
    const localNameStart = localOffset + 30;
    const dataStart = localNameStart + localNameLength + localExtraLength;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > centralOffset) fail('entry data exceeds archive bounds');
    const localNameBytes = buffer.subarray(localNameStart, localNameStart + localNameLength);
    const localName = localNameBytes.toString('utf8');
    if (!localNameBytes.equals(nameBytes)) fail(`local path bytes disagree: ${rawName}`);
    if (
      localName !== rawName || localMethod !== method || localFlags !== flags ||
      localCrc !== expectedCrc || localCompressedSize !== compressedSize ||
      localUncompressedSize !== uncompressedSize
    ) {
      fail(`local and central headers disagree: ${rawName}`);
    }
    localRanges.push({ start: localOffset, end: dataEnd, path: rawName });
    if (uncompressedSize > config.maxEntryUncompressedBytes) fail('per-entry expanded size limit exceeded');
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > config.maxUncompressedBytes) fail('total expanded size limit exceeded');
    if (uncompressedSize > 0 && compressedSize === 0) fail('impossible compression ratio');
    const ratio = uncompressedSize / Math.max(1, compressedSize);
    if (ratio > config.maxCompressionRatio) fail('compression ratio limit exceeded');

    const compressed = buffer.subarray(dataStart, dataEnd);
    let expanded;
    try {
      expanded = method === 0
        ? Buffer.from(compressed)
        : inflateRawSync(compressed, { maxOutputLength: config.maxEntryUncompressedBytes });
    } catch {
      fail(`entry decompression failed: ${rawName}`);
    }
    if (expanded.length !== uncompressedSize || crc32(expanded) !== expectedCrc) {
      fail(`entry size or CRC32 mismatch: ${rawName}`);
    }
    entries.push({ path: entryPath, compressedBytes: compressedSize, uncompressedBytes: uncompressedSize });
    cursor = recordEnd;
  }
  if (cursor !== eocd) fail('unexpected bytes in central directory');
  localRanges.sort((a, b) => a.start - b.start);
  for (let index = 1; index < localRanges.length; index += 1) {
    if (localRanges[index].start < localRanges[index - 1].end) {
      fail(`overlapping local file records: ${localRanges[index].path}`);
    }
  }
  return Object.freeze({
    entryCount: entries.length,
    compressedBytes: buffer.length,
    uncompressedBytes: totalUncompressed,
    maxCompressionRatio: entries.reduce(
      (max, entry) => Math.max(max, entry.uncompressedBytes / Math.max(1, entry.compressedBytes)),
      0
    ),
    entries: Object.freeze(entries),
  });
}
