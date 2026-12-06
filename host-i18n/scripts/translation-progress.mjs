#!/usr/bin/env node
/** Track generated draft IDs across scheduled runs without marking them approved. */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

export function selectUntranslatedBatch({ queue, progress = {}, limit = 50 }) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error('limit must be between 1 and 100');
  const processed = new Set(Array.isArray(progress.processedIds) ? progress.processedIds : []);
  const currentTasks = queue?.tasks || [];
  const alreadyProcessed = currentTasks.filter((task) => processed.has(task.id)).length;
  const tasks = currentTasks.filter((task) => !processed.has(task.id)).slice(0, limit);
  return {
    queue: { ...queue, tasks },
    progress: { schemaVersion: 1, processedIds: [...processed], generatedAt: progress.generatedAt || null },
    remaining: Math.max(0, currentTasks.length - alreadyProcessed - tasks.length),
  };
}

export function recordGeneratedDrafts({ progress = {}, result }) {
  if (!result || result.approval?.state !== 'not-approved' || result.approval?.requiresHumanApproval !== true) {
    throw new Error('Only unapproved translation draft reports can advance translation progress');
  }
  const processed = new Set(Array.isArray(progress.processedIds) ? progress.processedIds : []);
  let added = 0;
  for (const item of result.translations || []) {
    if (!item?.id || item.requiresHumanApproval !== true || !['draft', 'review'].includes(item.status)) continue;
    if (!processed.has(item.id)) { processed.add(item.id); added += 1; }
  }
  return { schemaVersion: 1, processedIds: [...processed].sort(), generatedAt: new Date().toISOString(), added };
}

if (process.argv[1] && resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const [command, ...args] = process.argv.slice(2);
  const readJson = (path, fallback = {}) => {
    try { return JSON.parse(readFileSync(path, 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
  };
  if (command === 'select') {
    const [queuePath, progressPath, outputPath, limitArg] = args;
    if (!queuePath || !progressPath || !outputPath) throw new Error('Usage: translation-progress.mjs select <queue.json> <progress.json> <selected.json> [limit]');
    const selected = selectUntranslatedBatch({ queue: readJson(queuePath), progress: readJson(progressPath), limit: Number(limitArg || 50) });
    writeFileSync(outputPath, `${JSON.stringify(selected.queue, null, 2)}\n`);
    process.stdout.write(`${JSON.stringify({ selected: selected.queue.tasks.length, remaining: selected.remaining }, null, 2)}\n`);
  } else if (command === 'record') {
    const [progressPath, outputPath, resultPath] = args;
    if (!progressPath || !outputPath || !resultPath) throw new Error('Usage: translation-progress.mjs record <progress.json> <output-progress.json> <draft-result.json>');
    const progress = recordGeneratedDrafts({ progress: readJson(progressPath), result: readJson(resultPath) });
    writeFileSync(outputPath, `${JSON.stringify({ schemaVersion: progress.schemaVersion, processedIds: progress.processedIds, generatedAt: progress.generatedAt }, null, 2)}\n`);
    process.stdout.write(`${JSON.stringify({ added: progress.added, processed: progress.processedIds.length }, null, 2)}\n`);
  } else throw new Error(`Unknown command: ${command}`);
}
