#!/usr/bin/env node
/** Validate machine/human translation batches before they can enter Thai translation memory. */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { extractPlaceholders } from './scan-thai-translation-work.mjs';

function captureGroupCount(source) {
  let count = 0;
  let inClass = false;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '\\') { i += 1; continue; }
    if (ch === '[') { inClass = true; continue; }
    if (ch === ']') { inClass = false; continue; }
    if (!inClass && ch === '(') {
      if (source[i + 1] !== '?') count += 1;
      else if (source.startsWith('(?<', i) && !['=', '!'].includes(source[i + 3])) count += 1;
    }
  }
  return count;
}

function sameSet(a, b) {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

export function validateThaiTranslationBatch({ queue, batch }) {
  const taskById = new Map((queue?.tasks || []).map((task) => [task.id, task]));
  const seen = new Set();
  const validated = [];
  const errors = [];
  for (const item of batch?.translations || []) {
    const task = taskById.get(item?.id);
    if (!task) { errors.push({ id: item?.id || '', reason: 'unknown_task' }); continue; }
    if (seen.has(item.id)) { errors.push({ id: item.id, reason: 'duplicate_task' }); continue; }
    seen.add(item.id);
    const confidence = Number(item.confidence);
    const provider = String(item.provider || '').trim();
    const translated = String(task.kind === 'pattern' ? item.replace || '' : item.targetText || '').trim();
    if (!translated) { errors.push({ id: item.id, reason: 'empty_translation' }); continue; }
    if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
      errors.push({ id: item.id, reason: 'invalid_confidence' }); continue;
    }
    if (!provider) { errors.push({ id: item.id, reason: 'missing_provider' }); continue; }

    if (task.kind === 'exact') {
      const sourceTokens = [...(task.placeholders || [])].sort();
      const targetTokens = extractPlaceholders(translated);
      if (!sameSet(sourceTokens, targetTokens)) {
        errors.push({ id: item.id, reason: 'placeholder_mismatch', expected: sourceTokens, actual: targetTokens });
        continue;
      }
    } else {
      let compiled = false;
      try { new RegExp(task.source, task.flags || ''); compiled = true; } catch { /* invalid source regex */ }
      if (!compiled || captureGroupCount(task.source) !== task.captureCount) {
        errors.push({ id: item.id, reason: 'invalid_source_pattern' }); continue;
      }
      const usedRefs = [...translated.matchAll(/\$(\d+)/g)].map((match) => Number(match[1]));
      if (usedRefs.some((ref) => ref < 1 || ref > task.captureCount)) {
        errors.push({ id: item.id, reason: 'capture_reference_out_of_range' }); continue;
      }
      const requiredRefs = (task.captureReferences || task.placeholders || [])
        .map((token) => Number(String(token).match(/^\$?(?:\{)?(\d+)(?:\})?$/)?.[1]))
        .filter(Number.isInteger);
      if (requiredRefs.some((ref) => !usedRefs.includes(ref))) {
        errors.push({ id: item.id, reason: 'capture_reference_missing', expected: requiredRefs, actual: usedRefs });
        continue;
      }
    }

    validated.push({
      id: task.id,
      kind: task.kind,
      sourceHash: task.sourceHash,
      ...(task.kind === 'pattern' ? { replace: translated } : { targetText: translated }),
      confidence,
      provider,
      providerModel: String(item.providerModel || ''),
      status: task.safetyReview || confidence < 0.95 ? 'review' : 'draft',
      requiresHumanApproval: true,
    });
  }
  for (const task of queue?.tasks || []) {
    if (!seen.has(task.id)) errors.push({ id: task.id, reason: 'missing_translation' });
  }
  return { valid: errors.length === 0, validatedCount: validated.length, errors, translations: validated };
}

if (process.argv[1] && resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const queue = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  const batch = JSON.parse(readFileSync(process.argv[3], 'utf8'));
  const result = validateThaiTranslationBatch({ queue, batch });
  const output = process.argv[4];
  if (output) writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify({ valid: result.valid, validatedCount: result.validatedCount, errors: result.errors.length }, null, 2)}\n`);
  if (!result.valid) process.exitCode = 1;
}
