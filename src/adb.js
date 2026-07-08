'use strict';

/**
 * Thin wrapper around the system `adb` binary. Nothing here bundles or
 * replaces adb, it just runs it and turns common failure modes into
 * friendlier errors.
 */

const { execFile } = require('child_process');

const DEFAULT_TIMEOUT_MS = 10000;

class AdbError extends Error {
  constructor(code, message, details) {
    super(message);
    this.name = 'AdbError';
    // One of: ADB_NOT_FOUND, DEVICE_OFFLINE, DEVICE_UNAUTHORIZED,
    // DEVICE_NOT_FOUND, CONNECTION_REFUSED, NO_ROUTE, TIMEOUT, UNKNOWN
    this.code = code;
    this.details = details || '';
  }
}

function classifyStderr(stderr) {
  const s = (stderr || '').toLowerCase();
  if (s.includes('device offline')) return 'DEVICE_OFFLINE';
  if (s.includes('unauthorized')) return 'DEVICE_UNAUTHORIZED';
  if (s.includes('not found') && (s.includes('device') || s.includes('no devices'))) return 'DEVICE_NOT_FOUND';
  if (s.includes('connection refused')) return 'CONNECTION_REFUSED';
  if (s.includes('no route to host')) return 'NO_ROUTE';
  if (s.includes('timed out') || s.includes('timeout')) return 'TIMEOUT';
  return 'UNKNOWN';
}

/**
 * Run `adbPath` with `args`, buffering output. For long-lived commands
 * (like logcat tailing) use child_process.spawn directly instead, this
 * helper is for short request/response style adb calls.
 */
function run(adbPath, args, opts = {}) {
  const timeout = opts.timeout || DEFAULT_TIMEOUT_MS;
  return new Promise((resolve, reject) => {
    execFile(adbPath, args, { timeout, maxBuffer: 1024 * 1024 * 16 }, (err, stdout, stderr) => {
      if (err) {
        if (err.code === 'ENOENT') {
          reject(new AdbError(
            'ADB_NOT_FOUND',
            `Could not run "${adbPath}". Install Android SDK platform-tools and make sure adb is on your PATH, or pass --adb-path.`,
            err.message
          ));
          return;
        }
        if (err.killed && err.signal === 'SIGTERM') {
          reject(new AdbError('TIMEOUT', `adb ${args.join(' ')} timed out after ${timeout}ms`, stderr));
          return;
        }
        const kind = classifyStderr(stderr);
        reject(new AdbError(kind, (stderr || err.message || 'adb command failed').trim(), stderr));
        return;
      }
      resolve({ stdout: stdout || '', stderr: stderr || '' });
    });
  });
}

/** `adb connect <target>`, returns the raw trimmed stdout. */
async function connect(adbPath, target) {
  const { stdout } = await run(adbPath, ['connect', target], { timeout: 8000 });
  return stdout.trim();
}

/**
 * `adb -s <target> get-state`, returns a lowercase state string such as
 * "device", "offline", "not-found", or "unknown". Never throws for a
 * missing/offline device, only for adb itself being unavailable.
 */
async function getState(adbPath, target) {
  try {
    const { stdout } = await run(adbPath, ['-s', target, 'get-state'], { timeout: 5000 });
    const state = stdout.trim().toLowerCase();
    return state || 'unknown';
  } catch (err) {
    if (err instanceof AdbError) {
      if (err.code === 'ADB_NOT_FOUND') throw err;
      if (err.code === 'DEVICE_NOT_FOUND') return 'not-found';
      return 'unknown';
    }
    throw err;
  }
}

/** `adb -s <target> shell <command>`, returns raw stdout. */
async function shell(adbPath, target, command, opts = {}) {
  const { stdout } = await run(adbPath, ['-s', target, 'shell', command], opts);
  return stdout;
}

module.exports = { AdbError, run, connect, getState, shell };
