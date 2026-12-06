import test from 'node:test';
import assert from 'node:assert/strict';
import { applyReviewedThaiBatch } from '../scripts/apply-reviewed-thai-batch.mjs';

const queue = { tasks: [
  { id: 'exact-1', kind: 'exact', source: 'Save {name}', sourceHash: 'a'.repeat(64) },
  { id: 'pattern-1', kind: 'pattern', source: '^Step (\\d+)$', flags: '', key: 'Step {1}', hint: 'Step', captureCount: 1, sourceHash: 'b'.repeat(64) },
] };
const validatedBatch = { valid: true, translations: [
  { id: 'exact-1', kind: 'exact', sourceHash: 'a'.repeat(64), targetText: 'บันทึก {name}', provider: 'test', confidence: 0.99 },
  { id: 'pattern-1', kind: 'pattern', sourceHash: 'b'.repeat(64), replace: 'ขั้นตอนที่ $1', provider: 'test', confidence: 0.99 },
] };

test('requires explicit approval and reviewer identity', () => {
  assert.throws(() => applyReviewedThaiBatch({ queue, validatedBatch, memory: {} }), /approval/);
  assert.throws(() => applyReviewedThaiBatch({ queue, validatedBatch, memory: {}, approve: true }), /reviewer/);
});

test('writes approved records with provenance and reviewer identity', () => {
  const result = applyReviewedThaiBatch({ queue, validatedBatch, memory: {}, approve: true, reviewedBy: 'reviewer@example.invalid' });
  assert.equal(result.applied, 2);
  assert.equal(result.memory.exact['exact-1'].status, 'approved');
  assert.equal(result.memory.exact['exact-1'].reviewedBy, 'reviewer@example.invalid');
  assert.equal(result.memory.patterns['pattern-1'].replace, 'ขั้นตอนที่ $1');
});
