#!/usr/bin/env node
/**
 * Compare a fork integration branch with upstream without modifying either ref.
 * Emits machine-readable JSON and a Markdown report for CI artifacts/step summaries.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

function arg(name, fallback) {
  const prefix = `--${name}=`;
  const found = process.argv.find((item) => item.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trimEnd();
}

function uniqueSorted(values) {
  return [...new Set(values.filter(Boolean))].sort();
}

const targetRef = arg('target-ref', process.env.UPSTREAM_TARGET_REF || 'origin/work/thai-foundation');
const upstreamRef = arg('upstream-ref', process.env.UPSTREAM_REF || 'upstream/main');
const reportDir = resolve(arg('report-dir', process.env.UPSTREAM_REPORT_DIR || 'reports/upstream'));

for (const ref of [targetRef, upstreamRef]) {
  git(['rev-parse', '--verify', `${ref}^{commit}`]);
}

const mergeBase = git(['merge-base', targetRef, upstreamRef]);
const [targetAhead, upstreamAhead] = git(['rev-list', '--left-right', '--count', `${targetRef}...${upstreamRef}`])
  .split(/\s+/).map(Number);
const upstreamCommits = git(['log', '--reverse', '--format=%H%x09%cs%x09%s', `${mergeBase}..${upstreamRef}`])
  .split('\n').filter(Boolean).map((line) => {
    const [sha, date, ...subject] = line.split('\t');
    return { sha, shortSha: sha.slice(0, 7), date, subject: subject.join('\t') };
  });
const targetFiles = uniqueSorted(git(['diff', '--name-only', '--find-renames', `${mergeBase}..${targetRef}`]).split('\n'));
const upstreamFiles = uniqueSorted(git(['diff', '--name-only', '--find-renames', `${mergeBase}..${upstreamRef}`]).split('\n'));
const targetSet = new Set(targetFiles);
const overlapFiles = upstreamFiles.filter((file) => targetSet.has(file));
const changedFiles = git(['diff', '--name-status', '--find-renames', `${mergeBase}..${upstreamRef}`])
  .split('\n').filter(Boolean).map((line) => {
    const [status, ...paths] = line.split('\t');
    return { status, paths };
  });
const targetSha = git(['rev-parse', targetRef]);
const upstreamSha = git(['rev-parse', upstreamRef]);

const report = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  targetRef,
  targetSha,
  upstreamRef,
  upstreamSha,
  mergeBase,
  targetAhead,
  upstreamAhead,
  updateAvailable: upstreamAhead > 0,
  upstreamCommitCount: upstreamCommits.length,
  upstreamCommits,
  upstreamChangedFileCount: upstreamFiles.length,
  changedFiles,
  targetChangedFileCount: targetFiles.length,
  overlapFileCount: overlapFiles.length,
  overlapFiles,
  recommendation: overlapFiles.length > 0 ? 'REVIEW_REQUIRED' : (upstreamAhead > 0 ? 'READY_FOR_INTEGRATION_REVIEW' : 'UP_TO_DATE'),
};

const lines = [
  '# Upstream Tracking Report',
  '',
  `- Generated: ${report.generatedAt}`,
  `- Target: \`${targetRef}\` (\`${targetSha.slice(0, 12)}\`)`,
  `- Upstream: \`${upstreamRef}\` (\`${upstreamSha.slice(0, 12)}\`)`,
  `- Merge base: \`${mergeBase.slice(0, 12)}\``,
  `- Divergence: target ahead **${targetAhead}**, upstream ahead **${upstreamAhead}**`,
  `- Upstream commits: **${upstreamCommits.length}**`,
  `- Upstream changed files: **${upstreamFiles.length}**`,
  `- Files changed on both sides: **${overlapFiles.length}**`,
  `- Recommendation: **${report.recommendation}**`,
  '',
  '## Upstream commits',
  '',
  ...(upstreamCommits.length ? upstreamCommits.map((item) => `- \`${item.shortSha}\` ${item.date} ${item.subject}`) : ['- No new commits.']),
  '',
  '## Shared/overlapping files requiring review',
  '',
  ...(overlapFiles.length ? overlapFiles.map((file) => `- \`${file}\``) : ['- None.']),
  '',
  '## Upstream file changes',
  '',
  ...(changedFiles.length ? changedFiles.map(({ status, paths }) => `- \`${status}\` ${paths.map((path) => `\`${path}\``).join(' → ')}`) : ['- None.']),
  '',
  '> This report is read-only. It does not merge, rebase, cherry-pick, push, translate, or modify repository files.',
  '',
];
const markdown = lines.join('\n');
mkdirSync(reportDir, { recursive: true });
writeFileSync(join(reportDir, 'upstream-report.json'), `${JSON.stringify(report, null, 2)}\n`);
writeFileSync(join(reportDir, 'upstream-report.md'), markdown);
if (process.env.GITHUB_STEP_SUMMARY) {
  writeFileSync(process.env.GITHUB_STEP_SUMMARY, markdown, { flag: 'a' });
}
process.stdout.write(markdown);
