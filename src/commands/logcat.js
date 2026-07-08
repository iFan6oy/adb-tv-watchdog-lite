'use strict';

const { spawn } = require('child_process');

/**
 * Build the adb args for a tag-filtered logcat tail. Uses the explicit
 * "TAG:LEVEL ... *:S" filterspec form (silence everything else) since
 * it's the most portable across adb/logcat versions.
 */
function buildArgs(target, tags, level) {
  const lvl = (level || 'V').toUpperCase();
  const specs = tags.map((t) => `${t}:${lvl}`);
  return ['-s', target, 'logcat', '-v', 'time', ...specs, '*:S'];
}

/**
 * Tail logcat for the given tags until Ctrl+C. Tags are always supplied
 * by the caller, there is no default tag list.
 */
function runLogcat(adbPath, target, tags, options = {}) {
  return new Promise((resolve) => {
    if (!tags || tags.length === 0) {
      console.error('logcat requires at least one tag, e.g.: adb-tv-watchdog logcat 192.168.1.50:5555 MyAppTag');
      process.exitCode = 1;
      resolve();
      return;
    }

    const args = buildArgs(target, tags, options.level);
    const child = spawn(adbPath, args, { stdio: ['ignore', 'inherit', 'pipe'] });

    let stderrBuf = '';
    child.stderr.on('data', (chunk) => {
      const text = chunk.toString();
      stderrBuf += text;
      process.stderr.write(text);
    });

    child.on('error', (err) => {
      if (err.code === 'ENOENT') {
        console.error(`Could not run "${adbPath}". Install Android SDK platform-tools and make sure adb is on your PATH, or pass --adb-path.`);
      } else {
        console.error(`Failed to start adb logcat: ${err.message}`);
      }
      process.exitCode = 1;
      resolve();
    });

    const onSigint = () => {
      child.kill('SIGTERM');
    };
    process.on('SIGINT', onSigint);

    child.on('exit', (code) => {
      process.removeListener('SIGINT', onSigint);
      if (code && code !== 0) {
        const lower = stderrBuf.toLowerCase();
        if (lower.includes('device offline')) {
          console.error(`Device ${target} is offline.`);
        } else if (lower.includes('unauthorized')) {
          console.error(`Device ${target} is unauthorized. Accept the debugging prompt on the TV screen.`);
        } else if (lower.includes('not found')) {
          console.error(`No device found at ${target}. Try "adb-tv-watchdog connect ${target}" first.`);
        }
        process.exitCode = code;
      }
      resolve();
    });
  });
}

module.exports = { runLogcat, buildArgs };
