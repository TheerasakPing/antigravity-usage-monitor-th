import test from 'node:test';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  acquireUpdateFileLock,
  applyUpdateDirectoryTransaction,
} from '../backend/updater/update-filesystem-transaction.mjs';

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'agy-update-fs-'));
  const source = join(root, 'source');
  const target = join(root, 'target');
  const backup = join(root, 'backup');
  mkdirSync(source);
  mkdirSync(target);
  return { root, source, target, backup };
}

function cleanup(root) {
  rmSync(root, { recursive: true, force: true });
}

test('exclusive update lock serializes concurrent writers on a real filesystem', () => {
  const { root } = fixture();
  const lockPath = join(root, 'data', '.plugin-update.lock');
  try {
    const attempts = [acquireUpdateFileLock(lockPath), acquireUpdateFileLock(lockPath)];
    assert.equal(attempts.filter(Boolean).length, 1);
    const holder = attempts.find(Boolean);
    assert.ok(existsSync(lockPath));
    const helperUrl = new URL('../backend/updater/update-filesystem-transaction.mjs', import.meta.url).href;
    const runChild = () => spawnSync(process.execPath, [
      '--input-type=module', '-e',
      `import { acquireUpdateFileLock } from ${JSON.stringify(helperUrl)}; const lock = acquireUpdateFileLock(${JSON.stringify(lockPath)}); console.log(lock ? 'acquired' : 'busy'); lock?.release();`,
    ], { encoding: 'utf8', timeout: 10000 });
    const blockedChild = runChild();
    assert.equal(blockedChild.status, 0, blockedChild.stderr);
    assert.match(blockedChild.stdout, /busy/);
    holder.release();
    assert.equal(existsSync(lockPath), false);

    const next = acquireUpdateFileLock(lockPath);
    assert.ok(next);
    next.release();
    const releasedChild = runChild();
    assert.equal(releasedChild.status, 0, releasedChild.stderr);
    assert.match(releasedChild.stdout, /acquired/);
  } finally {
    cleanup(root);
  }
});

test('exclusive update lock reclaims an expired lock from a dead process', () => {
  const { root } = fixture();
  const lockPath = join(root, 'data', '.plugin-update.lock');
  mkdirSync(join(root, 'data'));
  writeFileSync(lockPath, JSON.stringify({
    pid: 2147483647,
    createdAt: Date.now() - 120000,
    nonce: 'stale-owner',
  }));
  try {
    const lock = acquireUpdateFileLock(lockPath, { staleAfterMs: 1000 });
    assert.ok(lock);
    assert.notEqual(lock.nonce, 'stale-owner');
    lock.release();
  } finally {
    cleanup(root);
  }
});
test('filesystem transaction installs new files, prunes removed files, and preserves user data', () => {
  const { root, source, target, backup } = fixture();
  try {
    writeFileSync(join(source, 'plugin.json'), '{"version":"2.0.0"}');
    writeFileSync(join(source, 'new-runtime.mjs'), 'export const ok = true;');
    writeFileSync(join(target, 'plugin.json'), '{"version":"1.0.0"}');
    writeFileSync(join(target, 'removed-runtime.mjs'), 'old');
    mkdirSync(join(target, '.data'));
    writeFileSync(join(target, '.data', 'vault.sqlite'), 'keep-me');
    applyUpdateDirectoryTransaction({ sourceDir: source, targetDir: target, backupDir: backup });
    assert.equal(readFileSync(join(target, 'plugin.json'), 'utf8'), '{"version":"2.0.0"}');
    assert.equal(readFileSync(join(target, 'new-runtime.mjs'), 'utf8'), 'export const ok = true;');
    assert.equal(existsSync(join(target, 'removed-runtime.mjs')), false);
    assert.equal(readFileSync(join(target, '.data', 'vault.sqlite'), 'utf8'), 'keep-me');
  } finally {
    cleanup(root);
  }
});

test('filesystem transaction restores every original file after a partial copy failure', () => {
  const { root, source, target, backup } = fixture();
  let copyCount = 0;
  const partialCopy = (from, to, options) => {
    copyCount += 1;
    if (copyCount === 1 || copyCount === 3) {
      cpSync(from, to, options);
      return;
    }
    mkdirSync(to, { recursive: true });
    writeFileSync(join(to, 'plugin.json'), '{"version":"PARTIAL"}');
    writeFileSync(join(to, 'new-half-written.mjs'), 'partial');
    throw new Error('simulated disk-full during update');
  };
  try {
    writeFileSync(join(source, 'plugin.json'), '{"version":"2.0.0"}');
    writeFileSync(join(source, 'new-runtime.mjs'), 'new');
    writeFileSync(join(target, 'plugin.json'), '{"version":"1.0.0"}');
    writeFileSync(join(target, 'old-runtime.mjs'), 'old');
    assert.throws(
      () => applyUpdateDirectoryTransaction({
        sourceDir: source,
        targetDir: target,
        backupDir: backup,
        copyImpl: partialCopy,
      }),
      /simulated disk-full/
    );
    assert.equal(readFileSync(join(target, 'plugin.json'), 'utf8'), '{"version":"1.0.0"}');
    assert.equal(readFileSync(join(target, 'old-runtime.mjs'), 'utf8'), 'old');
    assert.equal(existsSync(join(target, 'new-half-written.mjs')), false);
    assert.equal(existsSync(join(target, 'new-runtime.mjs')), false);
  } finally {
    cleanup(root);
  }
});
test('filesystem transaction refuses symlinked install paths without touching their targets', (t) => {
  const { root, source, target, backup } = fixture();
  const outside = join(root, 'outside');
  mkdirSync(outside);
  writeFileSync(join(outside, 'important.txt'), 'untouched');
  writeFileSync(join(source, 'plugin.json'), '{"version":"2.0.0"}');
  symlinkSync(outside, join(target, 'linked-dir'), 'dir');
  try {
    assert.throws(
      () => applyUpdateDirectoryTransaction({ sourceDir: source, targetDir: target, backupDir: backup }),
      /symbolic link/
    );
    assert.equal(readFileSync(join(outside, 'important.txt'), 'utf8'), 'untouched');
  } finally {
    cleanup(root);
  }
});

test('filesystem transaction handles file-to-directory and directory-to-file replacements', () => {
  const { root, source, target, backup } = fixture();
  try {
    mkdirSync(join(source, 'became-dir'));
    writeFileSync(join(source, 'became-dir', 'child.txt'), 'nested');
    writeFileSync(join(source, 'became-file'), 'flat');
    writeFileSync(join(target, 'became-dir'), 'old-flat');
    mkdirSync(join(target, 'became-file'));
    writeFileSync(join(target, 'became-file', 'old-child.txt'), 'old-nested');

    applyUpdateDirectoryTransaction({ sourceDir: source, targetDir: target, backupDir: backup });
    assert.equal(readFileSync(join(target, 'became-dir', 'child.txt'), 'utf8'), 'nested');
    assert.equal(readFileSync(join(target, 'became-file'), 'utf8'), 'flat');
  } finally {
    cleanup(root);
  }
});
