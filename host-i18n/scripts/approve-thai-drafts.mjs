#!/usr/bin/env node
/** Approve an explicit, fully validated subset of a provider draft report. */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { validateThaiTranslationBatch } from './validate-thai-translation-batch.mjs';
import { applyReviewedThaiBatch } from './apply-reviewed-thai-batch.mjs';

export function approveThaiDrafts({ queue, draftReport, memory, ids, reviewer, approve = false, reviewedAt }) {
  if (!approve) throw new Error('Explicit --approve is required; drafts are never approved automatically');
  if (draftReport?.approval?.state !== 'not-approved' || draftReport?.approval?.requiresHumanApproval !== true) {
    throw new Error('Input must be an unapproved provider draft report that requires human approval');
  }
  const selectedIds = [...new Set((ids || []).map((id) => String(id).trim()).filter(Boolean))];
  if (!selectedIds.length) throw new Error('At least one exact translation task ID must be selected');
  const selected = new Set(selectedIds);
  const selectedTasks = (queue?.tasks || []).filter((task) => selected.has(task.id));
  if (selectedTasks.length !== selected.size) throw new Error('One or more selected task IDs are not present in the source queue');
  const selectedDrafts = (draftReport?.translations || []).filter((item) => selected.has(item.id));
  if (selectedDrafts.length !== selected.size) throw new Error('Every selected task must have a generated draft');
  const validation = validateThaiTranslationBatch({ queue: { ...queue, tasks: selectedTasks }, batch: { translations: selectedDrafts } });
  if (!validation.valid) throw new Error(`Selected drafts failed validation: ${JSON.stringify(validation.errors)}`);
  const applied = applyReviewedThaiBatch({ queue: { ...queue, tasks: selectedTasks }, validatedBatch: validation, memory, reviewedBy: reviewer, approve: true, reviewedAt });
  return { ...applied, approvedIds: selectedIds };
}

if (process.argv[1] && resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const [queuePath, draftPath, memoryPath, outputPath, reviewer, idsArg, approvalFlag] = process.argv.slice(2);
  if (!queuePath || !draftPath || !memoryPath || !outputPath || !reviewer || !idsArg) {
    throw new Error('Usage: approve-thai-drafts.mjs <queue.json> <draft-report.json> <memory.json> <out-memory.json> <reviewer> <comma-separated-task-ids> --approve');
  }
  const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
  const result = approveThaiDrafts({ queue: read(queuePath), draftReport: read(draftPath), memory: read(memoryPath), reviewer, ids: idsArg.split(','), approve: approvalFlag === '--approve' });
  writeFileSync(outputPath, `${JSON.stringify(result.memory, null, 2)}\n`, { mode: 0o600 });
  process.stdout.write(`${JSON.stringify({ approved: result.applied, approvedIds: result.approvedIds, outputPath }, null, 2)}\n`);
}
