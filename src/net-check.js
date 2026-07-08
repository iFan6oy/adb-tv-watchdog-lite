'use strict';

/**
 * Raw TCP reachability check, independent of adb's own connection state.
 * This is what lets `status` tell "device is off the network" apart from
 * "device is reachable but adb hasn't authorized this computer yet."
 */

const net = require('net');

/** Parse a "host:port" target. Returns null for anything else (serials, etc). */
function parseHostPort(target) {
  const m = /^([^\s:]+):(\d+)$/.exec((target || '').trim());
  if (!m) return null;
  return { host: m[1], port: Number(m[2]) };
}

/** Attempt a raw TCP connect to host:port with a short timeout. */
function checkTcp(host, port, timeoutMs = 2500) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;

    const finish = (reachable, reason) => {
      if (settled) return;
      settled = true;
      socket.removeAllListeners();
      socket.destroy();
      resolve({ reachable, reason: reason || null });
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false, 'timeout'));
    socket.once('error', (err) => finish(false, (err && (err.code || err.message)) || 'error'));

    socket.connect(port, host);
  });
}

module.exports = { parseHostPort, checkTcp };
