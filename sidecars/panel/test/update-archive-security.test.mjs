import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fetchTrustedUpdateResponse,
  isTrustedUpdateArchiveUrl,
  isTrustedUpdateResponseUrl,
  readBoundedUpdateResponse,
} from '../backend/update-archive-security.mjs';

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
