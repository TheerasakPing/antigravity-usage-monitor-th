import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPosixKeyringAdapter } from '../backend/account-keyring-store.mjs';
import { runWindowsCredentialStore } from '../backend/account-switch.mjs';

function nativeSpawn(file, args, options = {}) {
  const result = spawnSync(file, args, {
    ...options,
    encoding: options.encoding || 'utf8',
    maxBuffer: 1024 * 1024,
    windowsHide: true,
  });
  return {
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    error: result.error,
  };
}

test('native POSIX keyring stores, reads and deletes an isolated CI credential', async (t) => {
  if (process.platform !== 'darwin' && process.platform !== 'linux') {
    t.skip('POSIX keyring adapter is not used on Windows');
    return;
  }

  const service = `antigravity-usage-monitor-ci-${randomUUID()}`;
  const account = `ci-${process.pid}-${randomUUID()}`;
  const secret = `native-keyring-probe:${randomUUID()}`;
  const adapter = createPosixKeyringAdapter({
    platform: process.platform,
    env: process.env,
    runSpawn: nativeSpawn,
  });

  const capability = adapter.probe({ force: true });
  if (!capability.keyringAvailable) {
    if (process.env.AGY_REQUIRE_NATIVE_KEYRING === '1') {
      assert.fail(`Native keyring is required in CI but unavailable: ${capability.backend}`);
    }
    t.skip(`Native keyring unavailable on this host: ${capability.backend}`);
    return;
  }

  let stored = false;
  try {
    const write = adapter.writeSecret(service, account, secret, {
      label: 'Antigravity Usage Monitor CI Integration Test',
    });
    assert.deepEqual(write, { ok: true }, 'native keyring write must succeed');
    stored = true;

    const read = adapter.readSecret(service, account);
    assert.equal(read.ok, true, 'native keyring read must succeed');
    assert.equal(read.exists, true, 'native keyring entry must exist');
    assert.equal(read.value, secret, 'native keyring must return the exact secret');
  } finally {
    if (stored) {
      const deleted = adapter.deleteSecret(service, account);
      assert.equal(deleted.ok, true, 'CI keyring item must be deleted after the test');
    }
  }
});

test('Windows application credential switch writes and reads a disposable Credential Manager item', {
  skip: process.platform !== 'win32',
}, async () => {
  const root = await mkdtemp(join(tmpdir(), 'agy-native-wincred-'));
  const vault = join(root, 'vault.dpapi');
  const target = `AntigravityUsageMonitor:ci:${randomUUID()}`;
  const email = `ci-${randomUUID()}@example.invalid`;
  const refreshToken = `1//native-ci-${randomUUID()}`;
  const credential = JSON.stringify({
    auth_method: 'consumer',
    token: { refresh_token: refreshToken, token_type: 'Bearer' },
  });
  const previousAppData = process.env.APPDATA;
  const previousUserProfile = process.env.USERPROFILE;
  process.env.APPDATA = join(root, 'AppData', 'Roaming');
  process.env.USERPROFILE = root;

  const cleanupNativeCredential = () => {
    const source = String.raw`
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
public static class AgCiCredentialCleanup {
  [DllImport("advapi32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
  private static extern bool CredDeleteW(string target, UInt32 type, UInt32 flags);
  public static void Delete(string target) {
    if (!CredDeleteW(target, 1, 0)) {
      int error = Marshal.GetLastWin32Error();
      if (error != 1168) throw new Win32Exception(error);
    }
  }
}`;
    const result = spawnSync('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command',
      'Add-Type -TypeDefinition $env:AGY_CI_DELETE_SOURCE; [AgCiCredentialCleanup]::Delete($env:AGY_CI_CRED_TARGET)',
    ], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 10000,
      env: {
        ...process.env,
        AGY_CI_DELETE_SOURCE: source,
        AGY_CI_CRED_TARGET: target,
      },
    });
    assert.equal(result.status, 0, `Credential Manager cleanup failed: ${result.stderr || result.stdout}`);
  };

  try {
    const saved = await runWindowsCredentialStore({
      action: 'save', email, credential, vault, statusFile: '',
    });
    assert.deepEqual(saved.accounts, [email]);

    const switched = await runWindowsCredentialStore({
      action: 'switch',
      email,
      credential,
      vault,
      target,
      fallbacks: [],
      restartClients: false,
      statusFile: '',
    });
    assert.equal(switched.selectedEmail, email);

    const current = await runWindowsCredentialStore({
      action: 'readCurrent',
      target,
      fallbacks: [],
      vault,
      statusFile: '',
    });
    assert.equal(current.credential, credential, 'application must round-trip through Windows Credential Manager');
  } finally {
    try {
      cleanupNativeCredential();
    } finally {
      if (previousAppData === undefined) delete process.env.APPDATA;
      else process.env.APPDATA = previousAppData;
      if (previousUserProfile === undefined) delete process.env.USERPROFILE;
      else process.env.USERPROFILE = previousUserProfile;
      await rm(root, { recursive: true, force: true });
    }
  }
});
