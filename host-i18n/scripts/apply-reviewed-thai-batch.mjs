#!/usr/bin/env node
/** Persist only explicitly human-approved Host Thai translations into Translation Memory. */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

export function applyReviewedThaiBatch({ queue, validatedBatch, memory, reviewedBy, approve = false, reviewedAt = new Date().toISOString() }) {
  const reviewer = String(reviewedBy || '').trim();
  if (!approve || !reviewer) throw new Error('Explicit approval and a non-empty reviewer identity are required');
  if (validatedBatch?.valid !== true) throw new Error('Only a fully validated translation batch can be approved');
  const taskById = new Map((queue?.tasks || []).map((task) => [task.id, task]));
  const next = {
    ...memory,
    schemaVersion: 1,
    locale: 'th-TH',
    sourceLocale: 'en-US',
    exact: { ...(memory?.exact || {}) },
    patterns: { ...(memory?.patterns || {}) },
    lastUpdatedAt: reviewedAt,
  };
  let applied = 0;
  for (const item of validatedBatch.translations || []) {
    const task = taskById.get(item.id);
    if (!task || task.sourceHash !== item.sourceHash || task.kind !== item.kind) {
      throw new Error(`Translation task provenance mismatch: ${item.id}`);
    }
    const common = {
      sourceHash: task.sourceHash,
      provider: item.provider,
      providerModel: item.providerModel || '',
      confidence: item.confidence,
      status: 'approved',
      reviewedBy: reviewer,
      reviewedAt,
    };
    if (task.kind === 'exact') {
      next.exact[item.id] = { ...common, sourceText: task.source, targetText: item.targetText };
    } else {
      next.patterns[item.id] = {
        ...common,
        source: task.source,
        flags: task.flags || '',
        key: task.key || '',
        hint: task.hint || '',
        captureCount: task.captureCount,
        replace: item.replace,
      };
    }
    applied += 1;
  }
  return { memory: next, applied };
}

if (process.argv[1] && resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const [queuePath, validatedPath, memoryPath, outputPath, reviewer, approvalFlag] = process.argv.slice(2);
  if (!queuePath || !validatedPath || !memoryPath || !outputPath) {
    throw new Error('Usage: apply-reviewed-thai-batch.mjs <queue.json> <validated.json> <memory.json> <out.json> <reviewer> --approve');
  }
  const result = applyReviewedThaiBatch({
    queue: JSON.parse(readFileSync(queuePath, 'utf8')),
    validatedBatch: JSON.parse(readFileSync(validatedPath, 'utf8')),
    memory: JSON.parse(readFileSync(memoryPath, 'utf8')),
    reviewedBy: reviewer,
    approve: approvalFlag === '--approve',
  });
  writeFileSync(outputPath, `${JSON.stringify(result.memory, null, 2)}\n`);
  process.stdout.write(`Approved ${result.applied} translations into ${outputPath}\n`);
}
