import test from 'node:test';
import assert from 'node:assert/strict';
import { translateThaiQueue } from '../scripts/translate-thai-queue.mjs';

const queue = {
  glossary: { terms: { Save: 'บันทึก' } },
  tasks: [
    { id: 'exact-1', kind: 'exact', source: 'Save {name}', sourceHash: 'a'.repeat(64), placeholders: ['{name}'], safetyReview: false },
    { id: 'pattern-1', kind: 'pattern', source: '^Step (\\d+) of (\\d+)$', sourceHash: 'b'.repeat(64), flags: '', captureCount: 2, placeholders: ['{1}', '{2}'], captureReferences: ['$1', '$2'], safetyReview: true },
  ],
};

function fakeFetchWith(contents, calls) {
  let index = 0;
  return async (url, options) => {
    calls.push({ url, options });
    const content = Array.isArray(contents) ? contents[index++] : contents;
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: JSON.stringify(content) } }] }) };
  };
}

test('requires complete provider configuration before making a request', async () => {
  let called = false;
  await assert.rejects(() => translateThaiQueue({ queue, apiKey: 'secret', baseUrl: '', model: 'model', fetchImpl: async () => { called = true; } }), /all required/);
  assert.equal(called, false);
});

test('translates bounded batches, validates placeholders and keeps all output unapproved', async () => {
  const calls = [];
  const result = await translateThaiQueue({
    queue, apiKey: 'test-secret', baseUrl: 'https://translator.example/v1', model: 'test-model', batchSize: 1, limit: 2,
    fetchImpl: fakeFetchWith([
      { translations: [{ id: 'exact-1', targetText: 'บันทึก {name}', confidence: 0.99, needsReview: false }] },
      { translations: [{ id: 'pattern-1', replace: 'ขั้นตอน $1 จาก $2', confidence: 0.99, needsReview: false }] },
    ], calls),
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://translator.example/v1/chat/completions');
  assert.equal(calls[0].options.headers.authorization, 'Bearer test-secret');
  assert.equal(result.counts.drafted, 2);
  assert.equal(result.counts.needsReview, 1);
  assert.equal(result.approval.state, 'not-approved');
  assert.equal(result.translations.every((item) => item.requiresHumanApproval), true);
  assert.equal(result.translations[1].status, 'review');
});

test('rejects placeholder corruption and non-HTTPS remote endpoints', async () => {
  await assert.rejects(() => translateThaiQueue({ queue, apiKey: 'x', baseUrl: 'http://translator.example/v1', model: 'm' }), /HTTPS/);
  const result = await translateThaiQueue({
    queue: { tasks: [queue.tasks[0]] }, apiKey: 'x', baseUrl: 'https://translator.example/v1', model: 'm',
    fetchImpl: fakeFetchWith({ translations: [{ id: 'exact-1', targetText: 'บันทึก', confidence: 0.99 }] }, []),
  });
  assert.equal(result.counts.drafted, 0);
  assert.equal(result.counts.rejected, 1);
  assert.equal(result.rejected[0].reason, 'placeholder_mismatch');
});

test('keeps partial successful batches when a later provider request fails', async () => {
  let calls = 0;
  const result = await translateThaiQueue({
    queue, apiKey: 'test-secret', baseUrl: 'https://translator.example/v1', model: 'test-model', batchSize: 1, limit: 2,
    fetchImpl: async () => {
      calls += 1;
      if (calls === 2) throw new Error('network unavailable');
      return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: JSON.stringify({ translations: [
        { id: 'exact-1', targetText: 'บันทึก {name}', confidence: 0.99 },
      ] }) } }] }) };
    },
  });
  assert.equal(result.counts.drafted, 1);
  assert.equal(result.counts.rejected, 1);
  assert.equal(result.rejected[0].reason, 'provider_request_failed');
  assert.equal(result.batches[1].failure, 'provider_request_failed');
});
