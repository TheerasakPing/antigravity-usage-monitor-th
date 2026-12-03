import {
  closeSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { randomBytes } from 'node:crypto';

const PROTECTED_NAMES = new Set(['.git', '.data', 'node_modules', 'plan']);

function isProtectedPath(path) {
  const name = basename(String(path || '')).toLowerCase();
  return PROTECTED_NAMES.has(name) || name.startsWith('.update-staging-');
}

function copyFilter(sourcePath) {
  return !isProtectedPath(sourcePath);
}

function pidIsAlive(pid) {
  if (!Number.isSafeInteger(pid) || pid < 1) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code !== 'ESRCH';
  }
}

/** Acquire a cross-process update lock using an exclusive filesystem create. */
export function acquireUpdateFileLock(lockPath, { staleAfterMs = 30000 } = {}) {
  mkdirSync(dirname(lockPath), { recursive: true, mode: 0o700 });
  const nonce = randomBytes(16).toString('hex');
  let fd;
  try {
    fd = openSync(lockPath, 'wx', 0o600);
  } catch (error) {
    if (error?.code !== 'EEXIST') throw error;
    try {
      const stat = lstatSync(lockPath);
      if (stat.isSymbolicLink() || !stat.isFile() || stat.size > 4096) return null;
      const raw = readFileSync(lockPath, 'utf8');
      const holder = JSON.parse(raw);
      const age = Date.now() - Number(holder?.createdAt);
      if (age > staleAfterMs && !pidIsAlive(Number(holder?.pid))) {
        unlinkSync(lockPath);
        return acquireUpdateFileLock(lockPath, { staleAfterMs });
      }
      if (!holder || typeof holder.nonce !== 'string' || !Number.isFinite(age)) {
        if (Date.now() - stat.mtimeMs > staleAfterMs * 10) {
          unlinkSync(lockPath);
          return acquireUpdateFileLock(lockPath, { staleAfterMs });
        }
      }
    } catch (readError) {
      if (readError?.code === 'ENOENT') return acquireUpdateFileLock(lockPath, { staleAfterMs });
      try {
        const stat = lstatSync(lockPath);
        if (!stat.isSymbolicLink() && Date.now() - stat.mtimeMs > staleAfterMs * 10) {
          unlinkSync(lockPath);
          return acquireUpdateFileLock(lockPath, { staleAfterMs });
        }
      } catch {
        // Lock disappeared or cannot be safely reclaimed.
      }
      return null;
    }
    return null;
  }

  const record = { pid: process.pid, createdAt: Date.now(), nonce };
  try {
    writeFileSync(fd, JSON.stringify(record), 'utf8');
  } catch (error) {
    closeSync(fd);
    try { unlinkSync(lockPath); } catch { /* best-effort cleanup */ }
    throw error;
  }
  closeSync(fd);
  let released = false;
  return {
    nonce,
    release() {
      if (released) return;
      released = true;
      try {
        const current = JSON.parse(readFileSync(lockPath, 'utf8'));
        if (current?.nonce === nonce) unlinkSync(lockPath);
      } catch {
        // Another process already reclaimed or removed the lock.
      }
    },
  };
}
function assertNoSymlinks(rootDir) {
  if (!existsSync(rootDir)) return;
  for (const name of readdirSync(rootDir)) {
    const child = join(rootDir, name);
    if (isProtectedPath(child)) continue;
    const stat = lstatSync(child);
    if (stat.isSymbolicLink()) {
      throw new Error(`Refusing update because installed path is a symbolic link: ${child}`);
    }
    if (stat.isDirectory()) assertNoSymlinks(child);
  }
}

function prepareDestinationForSource(sourceDir, targetDir) {
  for (const name of readdirSync(sourceDir)) {
    const source = join(sourceDir, name);
    if (isProtectedPath(source)) continue;
    const target = join(targetDir, name);
    if (!existsSync(target)) continue;
    const sourceStat = lstatSync(source);
    const targetStat = lstatSync(target);
    if (sourceStat.isDirectory() !== targetStat.isDirectory()) {
      rmSync(target, { recursive: true, force: true });
    } else if (sourceStat.isDirectory()) {
      prepareDestinationForSource(source, target);
    }
  }
}

function pruneExtraneousFiles(targetDir, referenceDir) {
  if (!existsSync(targetDir) || !existsSync(referenceDir)) return;
  for (const name of readdirSync(targetDir)) {
    const target = join(targetDir, name);
    if (isProtectedPath(target)) continue;
    const reference = join(referenceDir, name);
    if (!existsSync(reference)) {
      rmSync(target, { recursive: true, force: true });
      continue;
    }
    const targetStat = lstatSync(target);
    const referenceStat = lstatSync(reference);
    if (targetStat.isDirectory() !== referenceStat.isDirectory()) {
      rmSync(target, { recursive: true, force: true });
    } else if (targetStat.isDirectory()) {
      pruneExtraneousFiles(target, reference);
    }
  }
}

/**
 * Apply a staged plugin tree with a real on-disk backup and rollback.
 * Protected user data and VCS/dependency directories are never copied or pruned.
 */
export function applyUpdateDirectoryTransaction({
  sourceDir,
  targetDir,
  backupDir,
  copyImpl = cpSync,
} = {}) {
  if (!sourceDir || !targetDir || !backupDir || !existsSync(sourceDir) || !existsSync(targetDir)) {
    throw new TypeError('Update transaction requires existing source and target directories');
  }
  if (lstatSync(targetDir).isSymbolicLink() || lstatSync(sourceDir).isSymbolicLink()) {
    throw new Error('Refusing update because the source or install root is a symbolic link');
  }
  assertNoSymlinks(sourceDir);
  assertNoSymlinks(targetDir);
  mkdirSync(backupDir, { recursive: true });
  copyImpl(targetDir, backupDir, { recursive: true, force: true, filter: copyFilter });

  try {
    prepareDestinationForSource(sourceDir, targetDir);
    copyImpl(sourceDir, targetDir, { recursive: true, force: true, filter: copyFilter });
    pruneExtraneousFiles(targetDir, sourceDir);
    return { ok: true, backupDir };
  } catch (updateError) {
    try {
      pruneExtraneousFiles(targetDir, backupDir);
      copyImpl(backupDir, targetDir, { recursive: true, force: true, filter: copyFilter });
      pruneExtraneousFiles(targetDir, backupDir);
    } catch (rollbackError) {
      throw new AggregateError(
        [updateError, rollbackError],
        'Plugin update failed and filesystem rollback was incomplete'
      );
    }
    throw updateError;
  }
}
