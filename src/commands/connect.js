'use strict';

const adb = require('../adb');

/** Classify adb's own stdout text from `adb connect`. */
function classifyConnectOutput(output) {
  const lower = (output || '').toLowerCase();
  if (lower.includes('already connected')) return { ok: true, alreadyConnected: true };
  if (lower.includes('connected to')) return { ok: true, alreadyConnected: false };
  if (
    lower.includes('failed') ||
    lower.includes('unable') ||
    lower.includes('refused') ||
    lower.includes('timed out') ||
    lower.includes('timeout') ||
    lower.includes('cannot') ||
    lower.includes('no route')
  ) {
    return { ok: false };
  }
  return { ok: null };
}

/** Run `adb connect` and classify the result, without printing anything. */
async function connectQuiet(adbPath, target) {
  try {
    const output = await adb.connect(adbPath, target);
    return { ...classifyConnectOutput(output), raw: output };
  } catch (err) {
    return { ok: false, error: err };
  }
}

/** Run `adb connect` and print a plain-language result, for the `connect` command. */
async function runConnect(adbPath, target) {
  const result = await connectQuiet(adbPath, target);

  if (result.error) {
    handleAdbError(result.error, target);
    return;
  }
  if (result.ok === true) {
    console.log(result.alreadyConnected ? `Already connected to ${target}.` : `Connected to ${target}.`);
    return;
  }
  if (result.ok === false) {
    console.error(`Could not connect to ${target}: ${result.raw || 'no response from adb'}`);
    console.error('Check that the device is on, on the same network, has ADB debugging enabled, and that "adb tcpip 5555" was run once over USB.');
    process.exitCode = 1;
    return;
  }
  console.log(result.raw || `No response from adb for ${target}.`);
}

/** Shared friendly-error printer used by every command. */
function handleAdbError(err, target) {
  if (err instanceof adb.AdbError) {
    console.error(`adb error (${err.code}): ${err.message}`);
  } else {
    console.error(`Unexpected error talking to adb for ${target}: ${err && err.message ? err.message : err}`);
  }
  process.exitCode = 1;
}

module.exports = { runConnect, connectQuiet, handleAdbError, classifyConnectOutput };
