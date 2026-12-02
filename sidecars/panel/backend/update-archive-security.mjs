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
