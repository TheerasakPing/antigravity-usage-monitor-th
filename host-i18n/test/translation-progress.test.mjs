import test from 'node:test';
import assert from 'node:assert/strict';
import { selectUntranslatedBatch, recordGeneratedDrafts } from '../scripts/translation-progress.mjs';

const queue = { tasks: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] };

test('selects next bounded batch without repeating generated draft IDs', () => {
  const selected = selectUntranslatedBatch({ queue, progress: { processedIds: ['a'] }, limit: 1 });
  assert.deepEqual(selected.queue.tasks.map((task) => task.id), ['b']);
  assert.equal(selected.remaining, 1);
});

test('records only valid unapproved drafts and never treats them as approved', () => {
  const progress = recordGeneratedDrafts({ progress: { processedIds: ['a'] }, result: {
    approval: { state: 'not-approved', requiresHumanApproval: true },
    translations: [
      { id: 'b', status: 'draft', requiresHumanApproval: true },
      { id: 'c', status: 'review', requiresHumanApproval: true },
      { id: 'd', status: 'approved', requiresHumanApproval: false },
    ],
  } });
  assert.deepEqual(progress.processedIds, ['a', 'b', 'c']);
  assert.equal(progress.added, 2);
});

test('refuses to advance progress from an approved or malformed report', () => {
  assert.throws(() => recordGeneratedDrafts({ result: { approval: { state: 'approved' }, translations: [] } }), /unapproved/);
});
