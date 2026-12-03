import { createHash, createPublicKey, timingSafeEqual, verify as verifySignature } from 'node:crypto';

/** Maximum compressed update archive accepted by the ZIP updater (100 MiB). */
export const MAX_UPDATE_ARCHIVE_BYTES = 100 * 1024 * 1024;

const INITIAL_UPDATE_HOSTS = new Set(['github.com', 'codeload.github.com']);
const REDIRECT_UPDATE_HOSTS = new Set([
  'github.com',
  'codeload.github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
]);

/** Validate a catalog-provided archive URL before making a request. */
export function isTrustedUpdateArchiveUrl(rawUrl, repository) {
  if (typeof rawUrl !== 'string' || typeof repository !== 'string' || !repository.trim()) {
    return false;
  }
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    if (!INITIAL_UPDATE_HOSTS.has(url.hostname.toLowerCase())) return false;
    const prefix = `/${repository.trim().toLowerCase()}`;
    const path = url.pathname.toLowerCase();
    return path === prefix || path.startsWith(`${prefix}/`);
  } catch {
    return false;
  }
}

/** Validate the final URL after Fetch has followed any HTTP redirects. */
export function isTrustedUpdateResponseUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const url = new URL(rawUrl);
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      REDIRECT_UPDATE_HOSTS.has(url.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}


/** Follow redirects manually so an untrusted redirect target is never requested. */
export async function fetchTrustedUpdateResponse(
  rawUrl,
  { fetchImpl = fetch, repository, signal, maxRedirects = 5 } = {}
) {
  if (!isTrustedUpdateArchiveUrl(rawUrl, repository)) {
    throw new Error('Update archive URL is outside the trusted repository');
  }
  if (typeof fetchImpl !== 'function') throw new TypeError('Fetch implementation is unavailable');
  if (!Number.isSafeInteger(maxRedirects) || maxRedirects < 0 || maxRedirects > 10) {
    throw new TypeError('Invalid update redirect limit');
  }

  let currentUrl = new URL(rawUrl).toString();
  let redirects = 0;
  while (true) {
    const response = await fetchImpl(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      ...(signal ? { signal } : {}),
    });
    if (response.status >= 300 && response.status < 400) {
      if (redirects >= maxRedirects) {
        await Promise.resolve(response.body?.cancel?.()).catch(() => {});
        throw new Error('Update archive exceeded the redirect limit');
      }
      const location = response.headers?.get?.('location');
      if (!location) throw new Error('Update archive redirect omitted Location');
      const nextUrl = new URL(location, currentUrl).toString();
      if (!isTrustedUpdateResponseUrl(nextUrl)) {
        await Promise.resolve(response.body?.cancel?.()).catch(() => {});
        throw new Error('Update archive redirect target is not trusted');
      }
      await Promise.resolve(response.body?.cancel?.()).catch(() => {});
      currentUrl = nextUrl;
      redirects += 1;
      continue;
    }
    if (!isTrustedUpdateResponseUrl(response.url || currentUrl)) {
      await Promise.resolve(response.body?.cancel?.()).catch(() => {});
      throw new Error('Update archive response URL is not trusted');
    }
    return response;
  }
}

/** Read a Fetch response stream while enforcing a hard byte limit. */
export async function readBoundedUpdateResponse(response, maxBytes = MAX_UPDATE_ARCHIVE_BYTES) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new TypeError('Invalid update archive size limit');
  }
  const headerValue = response?.headers?.get?.('content-length');
  if (headerValue != null && String(headerValue).trim() !== '') {
    const declaredBytes = Number(headerValue);
    if (!Number.isSafeInteger(declaredBytes) || declaredBytes < 0 || declaredBytes > maxBytes) {
      throw new Error('Update archive exceeds the maximum allowed download size');
    }
  }

  const reader = response?.body?.getReader?.();
  if (!reader) {
    if (typeof response?.arrayBuffer !== 'function') {
      throw new Error('Update archive response has no readable body');
    }
    const body = Buffer.from(await response.arrayBuffer());
    if (body.length > maxBytes) {
      throw new Error('Update archive exceeds the maximum allowed download size');
    }
    return body;
  }

  const chunks = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value);
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        await reader.cancel('Update archive size limit exceeded').catch(() => {});
        throw new Error('Update archive exceeds the maximum allowed download size');
      }
      chunks.push(chunk);
    }
  } finally {
    reader.releaseLock?.();
  }
  return Buffer.concat(chunks, totalBytes);
}

/** Resolve the trusted SHA-256 digest published by GitHub for an exact release asset. */
export function parseGitHubReleaseAssetDigest(release, repository, expectedVersion) {
  if (!release || release.draft || release.prerelease || !Array.isArray(release.assets)) {
    throw new Error('GitHub release metadata is not a published stable release');
  }
  const tag = String(release.tag_name || '').replace(/^v/i, '');
  if (tag !== String(expectedVersion || '').replace(/^v/i, '')) {
    throw new Error('GitHub release tag does not match the requested update version');
  }
  const asset = release.assets.find((item) => item?.name === 'usage-monitor.zip');
  if (!asset || !Number.isSafeInteger(asset.size) || asset.size < 1) {
    throw new Error('GitHub release ZIP asset metadata is missing');
  }
  const expectedUrl = `https://github.com/${repository}/releases/download/`;
  if (typeof asset.browser_download_url !== 'string' || !asset.browser_download_url.startsWith(expectedUrl)) {
    throw new Error('GitHub release ZIP asset URL is outside the trusted repository');
  }
  const match = /^sha256:([a-f0-9]{64})$/i.exec(String(asset.digest || ''));
  if (!match) throw new Error('GitHub release does not publish a SHA-256 asset digest');
  return Object.freeze({ sha256: match[1].toLowerCase(), size: asset.size, url: asset.browser_download_url });
}

/** Verify bytes against GitHub's SHA-256 release asset digest using constant-time comparison. */
export function verifyUpdateArchiveSha256(buffer, expectedDigest) {
  const expected = String(expectedDigest || '').trim().toLowerCase().replace(/^sha256:/, '');
  if (!/^[a-f0-9]{64}$/.test(expected)) throw new Error('Invalid trusted update SHA-256 digest');
  const actual = createHash('sha256').update(buffer).digest();
  const expectedBytes = Buffer.from(expected, 'hex');
  if (!timingSafeEqual(actual, expectedBytes)) {
    throw new Error('Update archive SHA-256 does not match the GitHub release digest');
  }
  return actual.toString('hex');
}

/** Verify a detached Ed25519 release signature against an explicitly trusted public key. */
export function verifyUpdateArchiveEd25519Signature(buffer, signature, publicKey) {
  if (!Buffer.isBuffer(buffer)) throw new TypeError('Update archive must be a Buffer');
  let signatureBytes;
  if (Buffer.isBuffer(signature)) {
    signatureBytes = signature;
  } else {
    const encoded = String(signature || '').trim();
    if (!encoded || encoded.length > 256 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
      throw new Error('Invalid Ed25519 release signature encoding');
    }
    signatureBytes = Buffer.from(encoded, 'base64');
    if (signatureBytes.toString('base64') !== encoded) {
      throw new Error('Non-canonical Ed25519 release signature encoding');
    }
  }
  if (signatureBytes.length !== 64) throw new Error('Invalid Ed25519 release signature length');
  let key;
  try {
    key = publicKey?.type === 'public' && publicKey.asymmetricKeyType
      ? publicKey
      : createPublicKey(publicKey);
  } catch {
    throw new Error('Invalid trusted Ed25519 release public key');
  }
  if (key.asymmetricKeyType !== 'ed25519') {
    throw new Error('Release signing key must use Ed25519');
  }
  if (!verifySignature(null, buffer, key, signatureBytes)) {
    throw new Error('Update archive Ed25519 signature verification failed');
  }
  return true;
}

/** Fetch release metadata from the exact GitHub API endpoint; redirects are not followed. */
export async function fetchTrustedReleaseAssetDigest(
  repository,
  expectedVersion,
  { fetchImpl = fetch, signal } = {}
) {
  if (typeof repository !== 'string' || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) {
    throw new TypeError('Invalid GitHub release repository');
  }
  const url = `https://api.github.com/repos/${repository}/releases/latest`;
  const response = await fetchImpl(url, {
    method: 'GET',
    redirect: 'error',
    headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    ...(signal ? { signal } : {}),
  });
  if (!response.ok || new URL(response.url || url).origin !== 'https://api.github.com') {
    throw new Error('Unable to retrieve trusted GitHub release metadata');
  }
  const contentLength = Number(response.headers?.get?.('content-length'));
  if (Number.isFinite(contentLength) && contentLength > 1024 * 1024) {
    throw new Error('GitHub release metadata exceeds the allowed size');
  }
  const raw = await response.text();
  if (Buffer.byteLength(raw, 'utf8') > 1024 * 1024) {
    throw new Error('GitHub release metadata exceeds the allowed size');
  }
  let release;
  try {
    release = JSON.parse(raw);
  } catch {
    throw new Error('GitHub release metadata is not valid JSON');
  }
  return parseGitHubReleaseAssetDigest(release, repository, expectedVersion);
}
