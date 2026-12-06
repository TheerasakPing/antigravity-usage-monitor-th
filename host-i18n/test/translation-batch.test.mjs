import test from 'node:test';
import assert from 'node:assert/strict';
import { validateThaiTranslationBatch } from '../scripts/validate-thai-translation-batch.mjs';

const queue = { tasks: [
  { id: 'exact-1', kind: 'exact', sourceHash: 'a'.repeat(64), placeholders: ['{name}'], safetyReview: false },
  { id: 'pattern-1', kind: 'pattern', sourceHash: 'b'.repeat(64), source: '^Step (\\d+) of (\\d+)$', flags: '', captureCount: 2, placeholders: ['{1}', '{2}'], safetyReview: true },
] };

test('validates exact placeholders and regex capture references', () => {
  const result = validateThaiTranslationBatch({ queue, batch: { translations: [
    { id: 'exact-1', targetText: 'บันทึก {name}', confidence: 0.99, provider: 'test' },
    { id: 'pattern-1', replace: 'ขั้นตอนที่ $1 จาก $2', confidence: 0.99, provider: 'test' },
  ] } });
  assert.equal(result.valid, true);
  assert.equal(result.validatedCount, 2);
  assert.equal(result.translations[0].status, 'draft');
  assert.equal(result.translations[1].status, 'review');
  assert.equal(result.translations.every((item) => item.requiresHumanApproval), true);
});

test('rejects dropped placeholders and out-of-range pattern references', () => {
  const result = validateThaiTranslationBatch({ queue, batch: { translations: [
    { id: 'exact-1', targetText: 'บันทึก', confidence: 0.99, provider: 'test' },
    { id: 'pattern-1', replace: 'ขั้นตอนที่ $1 จาก $3', confidence: 0.99, provider: 'test' },
  ] } });
  assert.equal(result.valid, false);
  assert.deepEqual(result.errors.map((item) => item.reason), ['placeholder_mismatch', 'capture_reference_out_of_range']);
});

test('requires every positional capture reference and counts named capture groups', () => {
  const namedQueue = { tasks: [{ id: 'named', kind: 'pattern', source: '^(?<step>\\d+)-(?<=x)(a)$', flags: '', captureCount: 2, placeholders: [], captureReferences: ['$1', '$2'] }] };
  const result = validateThaiTranslationBatch({ queue: namedQueue, batch: { translations: [
    { id: 'named', replace: 'ขั้นตอน $1', confidence: 0.99, provider: 'test' },
  ] } });
  assert.equal(result.valid, false);
  assert.equal(result.errors[0].reason, 'capture_reference_missing');
});
