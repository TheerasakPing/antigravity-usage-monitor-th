import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import {
  fetchTrustedReleaseAssetDigest,
  parseGitHubReleaseAssetDigest,
  verifyUpdateArchiveSha256,
  verifyUpdateArchiveEd25519Signature,
  fetchTrustedUpdateResponse,
  isTrustedUpdateArchiveUrl,
  isTrustedUpdateResponseUrl,
  readBoundedUpdateResponse,
} from '../backend/updater/update-archive-security.mjs';

test('ZIP updater accepts only HTTPS archive URLs for the configured GitHub repository', () => {
  const repo = 'yuhuan-dev/antigravity-usage-monitor';
  assert.equal(
    isTrustedUpdateArchiveUrl(`https://github.com/${repo}/releases/latest/download/plugin.zip`, repo),
    true
  );
  assert.equal(
    isTrustedUpdateArchiveUrl(`https://codeload.github.com/${repo}/zip/refs/heads/main`, repo),
    true
  );
  assert.equal(isTrustedUpdateArchiveUrl(`http://github.com/${repo}/archive/main.zip`, repo), false);
  assert.equal(isTrustedUpdateArchiveUrl(`https://github.com/${repo}.evil/archive.zip`, repo), false);
  assert.equal(isTrustedUpdateArchiveUrl('https://github.com/attacker/repo/archive.zip', repo), false);
  assert.equal(
    isTrustedUpdateArchiveUrl(`https://user:pass@github.com/${repo}/archive.zip`, repo),
    false
  );
});

test('ZIP updater validates redirect destinations and rejects non-HTTPS or untrusted hosts', () => {
  assert.equal(isTrustedUpdateResponseUrl('https://release-assets.githubusercontent.com/download/file'), true);
  assert.equal(isTrustedUpdateResponseUrl('https://objects.githubusercontent.com/assets/file'), true);
  assert.equal(isTrustedUpdateResponseUrl('https://evil.example/download/file'), false);
  assert.equal(isTrustedUpdateResponseUrl('http://github.com/yuhuan-dev/repo/archive.zip'), false);
  assert.equal(isTrustedUpdateResponseUrl('https://github.com.evil.example/file'), false);
});

test('bounded ZIP response reader rejects oversized Content-Length before reading', async () => {
  let reads = 0;
  const response = {
    headers: { get: () => '101' },
    body: { getReader: () => ({ read: async () => { reads += 1; return { done: true }; } }) },
  };
  await assert.rejects(readBoundedUpdateResponse(response, 100), /maximum allowed download size/);
  assert.equal(reads, 0);
});

test('bounded ZIP response reader caps streamed bytes even without Content-Length', async () => {
  let cancelled = false;
  const chunks = [Buffer.from('1234'), Buffer.from('5678')];
  const response = {
    headers: { get: () => null },
    body: {
      getReader: () => ({
        read: async () => chunks.length ? { done: false, value: chunks.shift() } : { done: true },
        cancel: async () => { cancelled = true; },
        releaseLock() {},
      }),
    },
  };
  await assert.rejects(readBoundedUpdateResponse(response, 6), /maximum allowed download size/);
  assert.equal(cancelled, true);
});

test('bounded ZIP response reader returns complete bytes under the configured limit', async () => {
  const response = {
    headers: { get: () => '6' },
    body: {
      getReader: () => {
        const chunks = [Buffer.from('abc'), Buffer.from('def')];
        return { read: async () => chunks.length ? { done: false, value: chunks.shift() } : { done: true }, releaseLock() {} };
      },
    },
  };
  assert.equal((await readBoundedUpdateResponse(response, 6)).toString(), 'abcdef');
});


test('trusted archive fetch blocks an untrusted redirect before requesting its destination', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return {
      status: 302,
      headers: { get: () => 'https://evil.example/payload.zip' },
      body: { cancel: async () => {} },
    };
  };
  await assert.rejects(
    fetchTrustedUpdateResponse(
      'https://github.com/yuhuan-dev/antigravity-usage-monitor/releases/latest/download/plugin.zip',
      { repository: 'yuhuan-dev/antigravity-usage-monitor', fetchImpl }
    ),
    /redirect target is not trusted/
  );
  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.redirect, 'manual');
});

test('trusted archive fetch follows an approved GitHub asset redirect manually', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    if (calls.length === 1) {
      return {
        status: 302,
        headers: { get: () => 'https://release-assets.githubusercontent.com/assets/plugin.zip' },
        body: { cancel: async () => {} },
      };
    }
    return {
      status: 200,
      ok: true,
      url,
      headers: { get: () => '5' },
      body: { getReader: () => ({ read: async () => ({ done: true }), releaseLock() {} }) },
    };
  };
  const response = await fetchTrustedUpdateResponse(
    'https://github.com/yuhuan-dev/antigravity-usage-monitor/releases/latest/download/plugin.zip',
    { repository: 'yuhuan-dev/antigravity-usage-monitor', fetchImpl }
  );
  assert.equal(response.status, 200);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, 'https://release-assets.githubusercontent.com/assets/plugin.zip');
  assert.equal(calls[1].options.redirect, 'manual');
});
import { buildZipBuffer } from '../scripts/pack-release-zip.mjs';
import { validateUpdateZip } from '../backend/updater/update-zip-validator.mjs';

function makeZip(name = 'usage-monitor/plugin.json', data = Buffer.from('{"version":"9.9.9"}')) {
  return buildZipBuffer([{ name, data }]);
}

test('ZIP validator accepts a normal release archive and reports expanded limits', () => {
  const report = validateUpdateZip(makeZip());
  assert.equal(report.entryCount, 1);
  assert.equal(report.uncompressedBytes, Buffer.byteLength('{"version":"9.9.9"}'));
  assert.equal(report.entries[0].path, 'usage-monitor/plugin.json');
});

test('ZIP validator rejects ZIP Slip paths including Windows separators and drive paths', () => {
  for (const name of ['../outside.txt', 'usage-monitor/../../outside.txt', 'C:\\Windows\\evil.dll', 'CON.txt', 'bad-name.']) {
    assert.throws(() => validateUpdateZip(makeZip(name)), /Unsafe update ZIP/);
  }
  const caseCollision = buildZipBuffer([
    { name: 'Readme.txt', data: Buffer.from('a') },
    { name: 'README.TXT', data: Buffer.from('b') },
  ]);
  assert.throws(() => validateUpdateZip(caseCollision), /case-colliding path/);
  const fileDirectoryCollision = buildZipBuffer([
    { name: 'folder', data: Buffer.from('file') },
    { name: 'folder/child.txt', data: Buffer.from('child') },
  ]);
  assert.throws(() => validateUpdateZip(fileDirectoryCollision), /file\/directory path collision/);
});

test('ZIP validator rejects Unix symbolic-link entries before extraction', () => {
  const zip = makeZip('usage-monitor/link');
  const nameLength = zip.readUInt16LE(26);
  const dataLength = zip.readUInt32LE(18);
  const centralOffset = 30 + nameLength + dataLength;
  zip.writeUInt32LE((0o120777 << 16) >>> 0, centralOffset + 38);
  assert.throws(() => validateUpdateZip(zip), /symbolic link entry rejected/);
});

test('ZIP validator enforces entry count, expanded bytes, and compression ratio', () => {
  const twoEntries = buildZipBuffer([
    { name: 'a.txt', data: Buffer.from('a') },
    { name: 'b.txt', data: Buffer.from('b') },
  ]);
  assert.throws(() => validateUpdateZip(twoEntries, { maxEntries: 1 }), /entry count limit/);
  assert.throws(() => validateUpdateZip(makeZip(), { maxUncompressedBytes: 4 }), /total expanded size limit/);
  assert.throws(
    () => validateUpdateZip(makeZip('large.txt', Buffer.alloc(64 * 1024))),
    /compression ratio limit/
  );
});

test('ZIP validator rejects payloads whose CRC no longer matches the central directory', () => {
  const zip = makeZip();
  const nameLength = zip.readUInt16LE(26);
  const dataLength = zip.readUInt32LE(18);
  const centralOffset = 30 + nameLength + dataLength;
  zip.writeUInt32LE(0, 14);
  zip.writeUInt32LE(0, centralOffset + 16);
  assert.throws(() => validateUpdateZip(zip), /CRC32 mismatch/);
});


test('release metadata binds the exact versioned asset to GitHub SHA-256', async () => {
  const bytes = Buffer.from('signed-by-digest');
  const digest = createHash('sha256').update(bytes).digest('hex');
  const release = {
    tag_name: 'v2.4.0',
    draft: false,
    prerelease: false,
    assets: [{
      name: 'usage-monitor.zip',
      size: bytes.length,
      digest: `sha256:${digest}`,
      browser_download_url: 'https://github.com/yuhuan-dev/antigravity-usage-monitor/releases/download/v2.4.0/usage-monitor.zip',
    }],
  };
  assert.deepEqual(
    parseGitHubReleaseAssetDigest(release, 'yuhuan-dev/antigravity-usage-monitor', '2.4.0'),
    {
      sha256: digest,
      size: bytes.length,
      url: release.assets[0].browser_download_url,
    }
  );
  assert.equal(verifyUpdateArchiveSha256(bytes, `sha256:${digest}`), digest);
  assert.throws(() => verifyUpdateArchiveSha256(Buffer.from('tampered'), digest), /does not match/);
  assert.throws(
    () => parseGitHubReleaseAssetDigest(release, 'yuhuan-dev/antigravity-usage-monitor', '2.3.9'),
    /tag does not match/
  );
  assert.throws(
    () => parseGitHubReleaseAssetDigest({ ...release, assets: [{ ...release.assets[0], digest: null }] }, 'yuhuan-dev/antigravity-usage-monitor', '2.4.0'),
    /does not publish a SHA-256/
  );
});

test('release digest fetch uses the exact GitHub API origin and rejects redirects', async () => {
  const bytes = Buffer.from('asset');
  const digest = createHash('sha256').update(bytes).digest('hex');
  let requested;
  const release = {
    tag_name: 'v2.4.0',
    assets: [{
      name: 'usage-monitor.zip',
      size: bytes.length,
      digest: `sha256:${digest}`,
      browser_download_url: 'https://github.com/yuhuan-dev/antigravity-usage-monitor/releases/download/v2.4.0/usage-monitor.zip',
    }],
  };
  const result = await fetchTrustedReleaseAssetDigest(
    'yuhuan-dev/antigravity-usage-monitor',
    '2.4.0',
    {
      fetchImpl: async (url, options) => {
        requested = { url, options };
        return { ok: true, url, text: async () => JSON.stringify(release) };
      },
    }
  );
  assert.equal(result.sha256, digest);
  assert.equal(requested.url, 'https://api.github.com/repos/yuhuan-dev/antigravity-usage-monitor/releases/latest');
  assert.equal(requested.options.redirect, 'error');
  await assert.rejects(
    fetchTrustedReleaseAssetDigest('yuhuan-dev/antigravity-usage-monitor', '2.4.0', {
      fetchImpl: async () => ({ ok: true, url: 'https://evil.example/release', text: async () => JSON.stringify(release) }),
    }),
    /trusted GitHub release metadata/
  );
});

test('ZIP validator rejects Windows reparse-point entries before extraction', () => {
  const zip = makeZip('usage-monitor/reparse');
  const nameLength = zip.readUInt16LE(26);
  const dataLength = zip.readUInt32LE(18);
  const centralOffset = 30 + nameLength + dataLength;
  zip.writeUInt32LE(0x0400, centralOffset + 38);
  assert.throws(() => validateUpdateZip(zip), /Windows reparse-point entry rejected/);
});

test('Ed25519 detached release signature verification rejects tampering and wrong trust keys', () => {
  const payload = Buffer.from('immutable release archive bytes');
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const signature = sign(null, payload, privateKey);
  assert.equal(verifyUpdateArchiveEd25519Signature(payload, signature, publicKey), true);
  assert.equal(verifyUpdateArchiveEd25519Signature(payload, signature.toString('base64'), publicKey), true);
  assert.throws(
    () => verifyUpdateArchiveEd25519Signature(Buffer.from('tampered'), signature, publicKey),
    /signature verification failed/
  );
  assert.throws(
    () => verifyUpdateArchiveEd25519Signature(payload, signature.subarray(0, 32), publicKey),
    /signature length/
  );
  assert.throws(
    () => verifyUpdateArchiveEd25519Signature(payload, signature, 'not a public key'),
    /Invalid trusted Ed25519/
  );
  const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
  assert.throws(
    () => verifyUpdateArchiveEd25519Signature(payload, signature, rsa.publicKey),
    /must use Ed25519/
  );
});
