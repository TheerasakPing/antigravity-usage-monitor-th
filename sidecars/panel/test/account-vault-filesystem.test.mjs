import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { mkdtemp, rm, writeFile, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runPosixCredentialStore } from '../backend/account-keyring-store.mjs';

test('POSIX vault rejects symlink targets and oversized vault files on a real filesystem', {
  skip: process.platform === 'win32',
}, async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'agy-vault-fs-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const outside = join(root, 'outside.json');
  const vault = join(root, 'vault.json');
  await writeFile(outside, JSON.stringify({ entries: [], selectedEmail: '' }));
  await symlink(outside, vault);

  const options = {
    platform: process.platform === 'darwin' ? 'darwin' : 'linux',
    env: {},
    homeDir: root,
    runSpawn: () => ({ status: 44, stdout: '', stderr: 'could not be found' }),
    fsOps: fs,
  };
  const request = (path) => ({
    action: 'list',
    vault: path,
    statusFile: '',
    fallbacks: [],
  });

  const symlinkResult = await runPosixCredentialStore(request(vault), options);
  assert.equal(symlinkResult.error, 'storeFailed');
  assert.equal(await fs.promises.readFile(outside, 'utf8'), JSON.stringify({ entries: [], selectedEmail: '' }));

  await fs.promises.unlink(vault);
  await writeFile(vault, 'x'.repeat(1024 * 1024 + 1));
  const oversizedResult = await runPosixCredentialStore(request(vault), options);
  assert.equal(oversizedResult.error, 'storeFailed');
});
