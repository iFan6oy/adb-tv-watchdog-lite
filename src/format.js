'use strict';

/** Formatting helpers that turn a status object into text output. */

function networkLabel(status) {
  if (!status.network || !status.network.checked) return 'n/a';
  return status.network.reachable ? 'up' : `down${status.network.reason ? `(${status.network.reason})` : ''}`;
}

function mediaLabel(status) {
  if (!status.media) return 'none';
  return `${status.media.state}:${status.media.package}`;
}

function focusLabel(status) {
  if (!status.focus) return 'unknown';
  return status.focus.component || status.focus.package || 'unknown';
}

function deviceLabel(status) {
  const device = status.device || {};
  const { model, manufacturer } = device;
  if (!model && !manufacturer) return 'unknown';
  if (manufacturer && model) return `${manufacturer} ${model}`;
  return model || manufacturer;
}

/** One compact, greppable line. Used by `watch`, and by `status --json=false` in a pinch. */
function toCompactLine(status) {
  const parts = [
    `ts=${status.timestamp}`,
    `target=${status.target}`,
    `net=${networkLabel(status)}`,
    `adb=${status.adbState}`,
    `device="${deviceLabel(status)}"`,
    `focus=${focusLabel(status)}`,
    `media=${mediaLabel(status)}`,
  ];
  return parts.join(' ');
}

/** Multi-line human-friendly block. Used by `status`. */
function toBlock(status) {
  const lines = [
    `Target:      ${status.target}`,
    `Network:     ${networkLabel(status)}`,
    `ADB state:   ${status.adbState}`,
    `Device:      ${deviceLabel(status)}`,
    `Focused app: ${focusLabel(status)}`,
    `Media:       ${mediaLabel(status)}`,
    `Checked at:  ${status.timestamp}`,
  ];
  return lines.join('\n');
}

const COMPARE_FIELDS = ['net', 'adb', 'device', 'focus', 'media'];

/** Names of the fields that differ between two status snapshots. */
function diffFields(prevStatus, nextStatus) {
  if (!prevStatus) return [];

  const prev = {
    net: networkLabel(prevStatus),
    adb: prevStatus.adbState,
    device: deviceLabel(prevStatus),
    focus: focusLabel(prevStatus),
    media: mediaLabel(prevStatus),
  };
  const next = {
    net: networkLabel(nextStatus),
    adb: nextStatus.adbState,
    device: deviceLabel(nextStatus),
    focus: focusLabel(nextStatus),
    media: mediaLabel(nextStatus),
  };

  return COMPARE_FIELDS.filter((key) => prev[key] !== next[key]);
}

module.exports = { networkLabel, mediaLabel, focusLabel, deviceLabel, toCompactLine, toBlock, diffFields };
