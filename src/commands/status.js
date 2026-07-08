'use strict';

const adb = require('../adb');
const { parseHostPort, checkTcp } = require('../net-check');
const {
  parseFocusedFromWindowDump,
  parseFocusedFromActivityDump,
  parseMediaSessions,
  pickActiveMediaSession,
} = require('../parse');

/** Focused app/activity, trying a couple of dumpsys sources in order. */
async function getFocusedApp(adbPath, target) {
  const windowDump = await adb.shell(adbPath, target, 'dumpsys window windows').catch(() => '');
  let focused = parseFocusedFromWindowDump(windowDump);

  if (!focused) {
    const altDump = await adb.shell(adbPath, target, 'dumpsys window').catch(() => '');
    focused = parseFocusedFromWindowDump(altDump);
  }
  if (!focused) {
    const activityDump = await adb.shell(adbPath, target, 'dumpsys activity activities').catch(() => '');
    focused = parseFocusedFromActivityDump(activityDump);
  }

  return focused;
}

/** Foreground media playback state, preferring a session that's actually PLAYING. */
async function getMedia(adbPath, target, focusedPackage) {
  const dump = await adb.shell(adbPath, target, 'dumpsys media_session').catch(() => '');
  const sessions = parseMediaSessions(dump);
  return pickActiveMediaSession(sessions, focusedPackage);
}

/** Device manufacturer/model from build props. */
async function getDeviceInfo(adbPath, target) {
  const [model, manufacturer] = await Promise.all([
    adb.shell(adbPath, target, 'getprop ro.product.model').then((s) => s.trim()).catch(() => ''),
    adb.shell(adbPath, target, 'getprop ro.product.manufacturer').then((s) => s.trim()).catch(() => ''),
  ]);
  return { model: model || null, manufacturer: manufacturer || null };
}

/**
 * Gather one full status snapshot: network reachability, adb state,
 * device info, focused app, and media playback state. If the device
 * isn't in the "device" adb state, the deeper dumpsys calls are skipped
 * entirely (no point waiting on timeouts for a device that's offline).
 */
async function gatherStatus(adbPath, target) {
  const timestamp = new Date().toISOString();
  const hostPort = parseHostPort(target);

  let network = { checked: false, reachable: null, reason: null };
  if (hostPort) {
    const result = await checkTcp(hostPort.host, hostPort.port);
    network = { checked: true, reachable: result.reachable, reason: result.reason };
  }

  const adbState = await adb.getState(adbPath, target); // throws only on ADB_NOT_FOUND

  const status = {
    timestamp,
    target,
    network,
    adbState,
    device: { model: null, manufacturer: null },
    focus: null,
    media: null,
  };

  if (adbState !== 'device') {
    return status;
  }

  const [device, focus] = await Promise.all([
    getDeviceInfo(adbPath, target),
    getFocusedApp(adbPath, target),
  ]);
  status.device = device;
  status.focus = focus;
  status.media = await getMedia(adbPath, target, focus ? focus.package : null);

  return status;
}

module.exports = { gatherStatus, getFocusedApp, getMedia, getDeviceInfo };
