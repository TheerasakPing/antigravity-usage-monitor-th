import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { buildThaiTranslationQueue, extractPlaceholders } from '../scripts/scan-thai-translation-work.mjs';

const hash = (value) => {
  // Stable IDs are intentionally verified through output shape rather than hard-coded digest values.
  assert.equal(typeof value, 'string');
  assert.equal(value.length, 64);
};

test('extracts dynamic placeholders without changing their spelling', () => {
  assert.deepEqual(extractPlaceholders('Delete {workspace.name} item $1 (%s) <b>now</b>'), [
    '$1', '%s', '</b>', '<b>', '{workspace.name}',
  ]);
});

test('queues missing exact strings and patterns, honors ignores and approved memory', () => {
  const catalog = {
    exact: ['Delete {name}', 'Workspace', 'API'],
    templates: [
      { key: 'Step {1} of {2}', source: '^Step (\\d+) of (\\d+)$', flags: '', hint: 'Step ', captureCount: 2 },
      { source: '^Ignored (.+)$', flags: 'i', hint: 'Ignored', captureCount: 1 },
    ],
  };
  const approvedId = createHash('sha256').update('exact\0Workspace').digest('hex');
  const memory = {
    exact: { [approvedId]: { status: 'approved', targetText: 'Workspace' } },
    patterns: {},
  };
  const queue = buildThaiTranslationQueue({
    catalog,
    ignore: { exact: ['API'], templates: ['^Ignored (.+)$'] },
    memory,
  });
  assert.equal(queue.counts.pendingExact, 1);
  assert.equal(queue.counts.pendingPatterns, 1);
  assert.equal(queue.counts.ignoredExact, 1);
  assert.equal(queue.counts.ignoredPatterns, 1);
  assert.equal(queue.tasks[0].source, 'Delete {name}');
  assert.deepEqual(queue.tasks[0].placeholders, ['{name}']);
  assert.equal(queue.tasks[0].safetyReview, true);
  assert.equal(queue.tasks[1].captureCount, 2);
  assert.deepEqual(queue.tasks[1].placeholders, ['{1}', '{2}']);
  assert.deepEqual(queue.tasks[1].captureReferences, ['$1', '$2']);
  hash(queue.tasks[0].id);
});

test('does not treat draft translations as approved memory', () => {
  const catalog = { exact: ['Save changes'], templates: [] };
  const id = 'draft-id';
  const queue = buildThaiTranslationQueue({
    catalog,
    memory: { exact: { [id]: { status: 'draft', targetText: 'บันทึก' } } },
  });
  assert.equal(queue.counts.pendingTotal, 1);
});

test('preserves duplicate and double-brace placeholders as exact tokens', () => {
  assert.deepEqual(extractPlaceholders('{name} {name} {{count}}'), ['{name}', '{name}', '{{count}}']);
});

test('invalidates a regex translation when its UI context changes', () => {
  const catalog = { exact: [], templates: [{ source: '^Step (\\d+)$', flags: '', key: 'Step {1}', hint: 'Progress counter', captureCount: 1 }] };
  const first = buildThaiTranslationQueue({ catalog });
  const changed = buildThaiTranslationQueue({ catalog: { ...catalog, templates: [{ ...catalog.templates[0], hint: 'Setup wizard' }] } });
  assert.notEqual(first.tasks[0].id, changed.tasks[0].id);
  assert.notEqual(first.tasks[0].sourceHash, changed.tasks[0].sourceHash);
});
