import test from 'node:test';
import assert from 'node:assert/strict';
import { approveThaiDrafts } from '../scripts/approve-thai-drafts.mjs';

const queue = { tasks: [
  { id: 'exact-1', kind: 'exact', source: 'Save {name}', sourceHash: 'a'.repeat(64), placeholders: ['{name}'], safetyReview: false },
  { id: 'exact-2', kind: 'exact', source: 'Delete account', sourceHash: 'b'.repeat(64), placeholders: [], safetyReview: true },
] };
const draftReport = { approval: { state: 'not-approved', requiresHumanApproval: true }, translations: [
  { id: 'exact-1', kind: 'exact', sourceHash: 'a'.repeat(64), targetText: 'บันทึก {name}', provider: 'https://provider.example', providerModel: 'thai-localizer-v1', confidence: 0.99, status: 'draft', requiresHumanApproval: true },
  { id: 'exact-2', kind: 'exact', sourceHash: 'b'.repeat(64), targetText: 'ลบบัญชี', provider: 'https://provider.example', providerModel: 'thai-localizer-v1', confidence: 0.99, status: 'review', requiresHumanApproval: true },
] };

test('requires explicit approval and an exact task selection', () => {
  assert.throws(() => approveThaiDrafts({ queue, draftReport, memory: {}, ids: ['exact-1'], reviewer: 'reviewer' }), /--approve/);
  assert.throws(() => approveThaiDrafts({ queue, draftReport, memory: {}, ids: [], reviewer: 'reviewer', approve: true }), /at least one/i);
});

test('approves only explicitly selected, revalidated drafts with reviewer provenance', () => {
  const result = approveThaiDrafts({ queue, draftReport, memory: {}, ids: ['exact-1'], reviewer: 'human-reviewer', approve: true });
  assert.equal(result.applied, 1);
  assert.deepEqual(result.approvedIds, ['exact-1']);
  assert.equal(result.memory.exact['exact-1'].status, 'approved');
  assert.equal(result.memory.exact['exact-1'].reviewedBy, 'human-reviewer');
  assert.equal(result.memory.exact['exact-1'].providerModel, 'thai-localizer-v1');
  assert.equal(result.memory.exact['exact-2'], undefined);
});

test('rejects a draft whose placeholder was corrupted', () => {
  const bad = { ...draftReport, translations: [{ ...draftReport.translations[0], targetText: 'บันทึก' }] };
  assert.throws(() => approveThaiDrafts({ queue, draftReport: bad, memory: {}, ids: ['exact-1'], reviewer: 'human-reviewer', approve: true }), /failed validation/);
});

test('refuses to approve an input that is not marked as an unapproved draft report', () => {
  assert.throws(() => approveThaiDrafts({ queue, draftReport: { translations: draftReport.translations }, memory: {}, ids: ['exact-1'], reviewer: 'reviewer', approve: true }), /unapproved provider draft/);
});
