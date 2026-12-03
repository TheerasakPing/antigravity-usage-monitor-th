import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createPosixKeyringAdapter } from '../backend/account-keyring-store.mjs';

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
    secret.replace(/./g, '\\0');
  }
});

test('Windows Credential Manager round-trips an isolated generic credential', {
  skip: process.platform !== 'win32',
}, () => {
  const target = `AntigravityUsageMonitor:ci:${randomUUID()}`;
  const secret = `native-credential-manager-probe:${randomUUID()}`;
  const script = String.raw`
$ErrorActionPreference = 'Stop'
$source = @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;

public static class AgCiCredential {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  private struct CREDENTIAL {
    public UInt32 Flags, Type;
    public string TargetName, Comment;
    public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;
    public UInt32 CredentialBlobSize;
    public IntPtr CredentialBlob;
    public UInt32 Persist, AttributeCount;
    public IntPtr Attributes;
    public string TargetAlias, UserName;
  }
  [DllImport("advapi32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
  private static extern bool CredWriteW(ref CREDENTIAL credential, UInt32 flags);
  [DllImport("advapi32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
  private static extern bool CredReadW(string target, UInt32 type, UInt32 flags, out IntPtr credential);
  [DllImport("advapi32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
  private static extern bool CredDeleteW(string target, UInt32 type, UInt32 flags);
  [DllImport("advapi32.dll")]
  private static extern void CredFree(IntPtr buffer);

  public static void Write(string target, string value) {
    byte[] bytes = System.Text.Encoding.UTF8.GetBytes(value);
    GCHandle pin = GCHandle.Alloc(bytes, GCHandleType.Pinned);
    try {
      CREDENTIAL c = new CREDENTIAL {
        Type=1, TargetName=target, UserName="ci",
        CredentialBlob=pin.AddrOfPinnedObject(),
        CredentialBlobSize=(UInt32)bytes.Length, Persist=2
      };
      if (!CredWriteW(ref c, 0)) throw new Win32Exception(Marshal.GetLastWin32Error());
    } finally { pin.Free(); Array.Clear(bytes, 0, bytes.Length); }
  }
  public static string Read(string target) {
    IntPtr p;
    if (!CredReadW(target, 1, 0, out p)) throw new Win32Exception(Marshal.GetLastWin32Error());
    try {
      CREDENTIAL c=(CREDENTIAL)Marshal.PtrToStructure(p, typeof(CREDENTIAL));
      byte[] bytes=new byte[c.CredentialBlobSize];
      if (bytes.Length>0) Marshal.Copy(c.CredentialBlob, bytes, 0, bytes.Length);
      try { return System.Text.Encoding.UTF8.GetString(bytes); }
      finally { Array.Clear(bytes, 0, bytes.Length); }
    } finally { CredFree(p); }
  }
  public static void Delete(string target) {
    if (!CredDeleteW(target, 1, 0)) {
      int e=Marshal.GetLastWin32Error();
      if (e != 1168) throw new Win32Exception(e);
    }
  }
}
'@
Add-Type -TypeDefinition $source
$target = $env:AGY_CI_CRED_TARGET
$value = $env:AGY_CI_CRED_VALUE
try {
  [AgCiCredential]::Write($target, $value)
  $actual = [AgCiCredential]::Read($target)
  if ($actual -cne $value) { throw 'Credential Manager round-trip mismatch' }
  Write-Output 'NATIVE_CREDENTIAL_MANAGER_PASS'
} finally {
  [AgCiCredential]::Delete($target)
}
`;
  const shell = process.env.SystemRoot
    ? `${process.env.SystemRoot}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`
    : 'powershell.exe';
  const result = spawnSync(shell, [
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script,
  ], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 15000,
    env: { ...process.env, AGY_CI_CRED_TARGET: target, AGY_CI_CRED_VALUE: secret },
  });
  assert.equal(result.status, 0, `Credential Manager native probe failed: ${result.stderr || result.stdout}`);
  assert.match(result.stdout, /NATIVE_CREDENTIAL_MANAGER_PASS/);
});
