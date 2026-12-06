#!/usr/bin/env node
/**
 * Build an offline, deterministic work queue for missing Host UI Thai translations.
 * This script never writes a Host pack or changes approved translation memory.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_CATALOG = join(ROOT, 'sources', 'en-US.catalog.json');
const DEFAULT_IGNORE = join(ROOT, 'sources', 'ignore.json');
const DEFAULT_MEMORY = join(ROOT, 'translation-work', 'th-TH.memory.json');
const DEFAULT_GLOSSARY = join(ROOT, 'translation-work', 'th-TH.glossary.json');
const DEFAULT_OUT = join(ROOT, 'translation-work', 'generated');

function option(name, fallback) {
  const prefix = `--${name}=`;
  const item = process.argv.find((arg) => arg.startsWith(prefix));
  return item ? item.slice(prefix.length) : fallback;
}

function sha256(value) {
  return createHash('sha256').update(String(value), 'utf8').digest('hex');
}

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

export function extractPlaceholders(value) {
  const text = String(value ?? '');
  // One combined expression preserves duplicates and avoids matching the inner
  // single-brace token inside a double-brace template token.
  const tokenPattern = /\{\{[^{}]+\}\}|\{[A-Za-z0-9_.-]+\}|\$\d+|%[sdif]|<\/?[A-Za-z][^>]*>/g;
  return [...text.matchAll(tokenPattern)].map((match) => match[0]).sort();
}

function needsSafetyReview(text) {
  return /\b(delete|remove|reset|security|permission|credential|password|token|authorize|authorization|access|allow|deny|disable|enable|revoke|wipe|discard|overwrite)\b/i.test(String(text));
}

export function buildThaiTranslationQueue({ catalog, ignore = {}, memory = {}, glossary = {}, sourceCatalogHash = '' }) {
  const ignoredExact = new Set(Array.isArray(ignore.exact) ? ignore.exact : []);
  const ignoredPatterns = new Set(Array.isArray(ignore.templates) ? ignore.templates : []);
  const exactMemory = memory.exact && typeof memory.exact === 'object' ? memory.exact : {};
  const patternMemory = memory.patterns && typeof memory.patterns === 'object' ? memory.patterns : {};
  const exactTasks = [];
  const patternTasks = [];
  let ignoredExactCount = 0;
  let ignoredPatternCount = 0;

  for (const source of catalog.exact || []) {
    if (ignoredExact.has(source)) { ignoredExactCount += 1; continue; }
    const id = sha256(`exact\0${source}`);
    const record = exactMemory[id];
    if (record?.status === 'approved' && typeof record.targetText === 'string' && record.targetText.trim()) continue;
    exactTasks.push({
      id,
      kind: 'exact',
      source,
      sourceHash: sha256(source),
      placeholders: extractPlaceholders(source),
      safetyReview: needsSafetyReview(source),
      status: record?.status === 'review' ? 'REVIEW' : 'PENDING',
    });
  }

  for (const item of catalog.templates || []) {
    const source = String(item.source || '');
    if (!source) continue;
    if (ignoredPatterns.has(source)) { ignoredPatternCount += 1; continue; }
    const flags = typeof item.flags === 'string' ? item.flags : '';
    const key = String(item.key || '');
    const hint = String(item.hint || '');
    // A regex may be unchanged while its UI key/context changes the correct Thai wording.
    const provenance = `${flags}\0${source}\0${key}\0${hint}`;
    const id = sha256(`pattern\0${provenance}`);
    const record = patternMemory[id];
    if (record?.status === 'approved' && typeof record.replace === 'string' && record.replace.trim()) continue;
    patternTasks.push({
      id,
      kind: 'pattern',
      source,
      sourceHash: sha256(provenance),
      flags,
      key,
      hint,
      captureCount: Number.isInteger(item.captureCount) ? item.captureCount : captureGroupCount(source),
      placeholders: extractPlaceholders(item.key || ''),
      captureReferences: Array.from({ length: Number.isInteger(item.captureCount) ? item.captureCount : captureGroupCount(source) }, (_, index) => `$${index + 1}`),
      safetyReview: needsSafetyReview(`${item.key || ''} ${source} ${item.hint || ''}`),
      status: record?.status === 'review' ? 'REVIEW' : 'PENDING',
    });
  }

  const tasks = [...exactTasks, ...patternTasks];
  const safetyReviewCount = tasks.filter((task) => task.safetyReview).length;
  return {
    schemaVersion: 1,
    locale: 'th-TH',
    sourceLocale: 'en-US',
    generatedAt: new Date().toISOString(),
    sourceCatalogHash,
    glossary: glossary.terms && typeof glossary.terms === 'object' ? glossary.terms : {},
    counts: {
      sourceExact: (catalog.exact || []).length,
      sourcePatterns: (catalog.templates || []).length,
      ignoredExact: ignoredExactCount,
      ignoredPatterns: ignoredPatternCount,
      approvedExact: (catalog.exact || []).length - ignoredExactCount - exactTasks.length,
      approvedPatterns: (catalog.templates || []).length - ignoredPatternCount - patternTasks.length,
      pendingExact: exactTasks.length,
      pendingPatterns: patternTasks.length,
      pendingTotal: tasks.length,
      safetyReview: safetyReviewCount,
    },
    tasks,
  };
}

export function runScan({ catalogPath = DEFAULT_CATALOG, ignorePath = DEFAULT_IGNORE, memoryPath = DEFAULT_MEMORY, glossaryPath = DEFAULT_GLOSSARY, outDir = DEFAULT_OUT } = {}) {
  const catalogRaw = readFileSync(catalogPath, 'utf8');
  const catalog = JSON.parse(catalogRaw);
  const ignore = JSON.parse(readFileSync(ignorePath, 'utf8'));
  const memory = JSON.parse(readFileSync(memoryPath, 'utf8'));
  const glossary = JSON.parse(readFileSync(glossaryPath, 'utf8'));
  const queue = buildThaiTranslationQueue({ catalog, ignore, memory, glossary, sourceCatalogHash: sha256(catalogRaw) });
  mkdirSync(outDir, { recursive: true });
  const jsonPath = join(outDir, 'th-TH-pending.json');
  const reportPath = join(outDir, 'th-TH-summary.md');
  writeFileSync(jsonPath, `${JSON.stringify(queue, null, 2)}\n`);
  const c = queue.counts;
  const report = [
    '# Host Thai Translation Queue', '',
    `- Catalog SHA-256: \`${queue.sourceCatalogHash}\``,
    `- Exact strings: ${c.sourceExact} (ignored ${c.ignoredExact}, approved ${c.approvedExact}, pending ${c.pendingExact})`,
    `- Template patterns: ${c.sourcePatterns} (ignored ${c.ignoredPatterns}, approved ${c.approvedPatterns}, pending ${c.pendingPatterns})`,
    `- Pending total: **${c.pendingTotal}**`,
    `- Safety-sensitive tasks requiring human review: **${c.safetyReview}**`, '',
    '> Offline scan only. No translation is fabricated, no source pack is written, and no draft is marked approved.', '',
  ].join('\n');
  writeFileSync(reportPath, report);
  return { queue, jsonPath, reportPath, report };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = runScan({
    catalogPath: option('catalog', DEFAULT_CATALOG),
    ignorePath: option('ignore', DEFAULT_IGNORE),
    memoryPath: option('memory', DEFAULT_MEMORY),
    glossaryPath: option('glossary', DEFAULT_GLOSSARY),
    outDir: option('out-dir', DEFAULT_OUT),
  });
  process.stdout.write(`${result.report}\nJSON: ${result.jsonPath}\n`);
}
