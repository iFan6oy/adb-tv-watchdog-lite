'use strict';

const { gatherStatus } = require('./status');
const { toCompactLine, diffFields } = require('../format');
const { handleAdbError } = require('./connect');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Poll `gatherStatus` on an interval and print one line per cycle. Each
 * line carries a trailing `changed=` field listing exactly which fields
 * flipped since the previous cycle, so `grep -v changed=-` (or similar)
 * surfaces only the moments something actually happened.
 */
async function runWatch(adbPath, target, options = {}) {
  const intervalSeconds = Number(options.interval) || 5;
  const intervalMs = Math.max(1, intervalSeconds) * 1000;
  const json = !!options.json;
  const once = !!options.once;

  let prev = null;
  let stopped = false;

  const onSigint = () => {
    stopped = true;
    console.log('\nStopping watch.');
    process.exit(0);
  };
  process.on('SIGINT', onSigint);

  while (!stopped) {
    let status;
    try {
      status = await gatherStatus(adbPath, target);
    } catch (err) {
      handleAdbError(err, target);
      process.removeListener('SIGINT', onSigint);
      return;
    }

    const changed = diffFields(prev, status);

    if (json) {
      console.log(JSON.stringify({ ...status, changed }));
    } else {
      const changedLabel = prev === null ? 'initial' : (changed.length ? changed.join(',') : '-');
      console.log(`${toCompactLine(status)} changed=${changedLabel}`);
    }

    prev = status;

    if (once) break;
    await sleep(intervalMs);
  }

  process.removeListener('SIGINT', onSigint);
}

module.exports = { runWatch };
