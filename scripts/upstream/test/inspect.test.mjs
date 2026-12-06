import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const script = resolve('scripts/upstream/inspect.mjs');

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function commit(cwd, message) {
  git(cwd, 'add', '-A');
  git(cwd, '-c', 'user.name=Automation Test', '-c', 'user.email=automation@example.invalid', 'commit', '-m', message);
}

test('reports divergence, new upstream commits and overlapping paths without changing refs', () => {
  const root = mkdtempSync(join(tmpdir(), 'upstream-inspect-'));
  try {
    git(root, 'init', '-b', 'seed');
    git(root, 'config', 'user.name', 'Automation Test');
    git(root, 'config', 'user.email', 'automation@example.invalid');
    writeFileSync(join(root, 'base.txt'), 'base\n');
    writeFileSync(join(root, 'shared.txt'), 'base\n');
    commit(root, 'base');
    const base = git(root, 'rev-parse', 'HEAD');

    git(root, 'checkout', '-b', 'target');
    writeFileSync(join(root, 'target.txt'), 'local\n');
    writeFileSync(join(root, 'shared.txt'), 'local change\n');
    commit(root, 'target change');
    const targetSha = git(root, 'rev-parse', 'target');

    git(root, 'checkout', '-b', 'upstream/main', base);
    writeFileSync(join(root, 'upstream.txt'), 'upstream\n');
    writeFileSync(join(root, 'shared.txt'), 'upstream change\n');
    commit(root, 'upstream change');
    const upstreamSha = git(root, 'rev-parse', 'upstream/main');

    const reportDir = join(root, 'out');
    const result = spawnSync(process.execPath, [script, '--target-ref=target', '--upstream-ref=upstream/main', `--report-dir=${reportDir}`], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, GITHUB_STEP_SUMMARY: '' },
    });
    assert.equal(result.status, 0, result.stderr);
    const report = JSON.parse(readFileSync(join(reportDir, 'upstream-report.json'), 'utf8'));
    assert.equal(report.targetSha, targetSha);
    assert.equal(report.upstreamSha, upstreamSha);
    assert.equal(report.mergeBase, base);
    assert.equal(report.targetAhead, 1);
    assert.equal(report.upstreamAhead, 1);
    assert.equal(report.upstreamCommitCount, 1);
    assert.deepEqual(report.overlapFiles, ['shared.txt']);
    assert.equal(report.recommendation, 'REVIEW_REQUIRED');
    assert.equal(git(root, 'rev-parse', 'target'), targetSha);
    assert.equal(git(root, 'rev-parse', 'upstream/main'), upstreamSha);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
