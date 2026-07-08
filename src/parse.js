'use strict';

/**
 * Best-effort parsing of generic `dumpsys` text output. Android's dumpsys
 * formatting has drifted across versions before and will again, so each
 * lookup tries a couple of known field names in order and returns null if
 * none of them match rather than throwing.
 */

/** Turn a raw "pkg/.Activity" or "pkg/pkg.Activity" token into parts. */
function splitComponent(raw) {
  const token = (raw || '').trim().split(/\s+/)[0].replace(/[{}]+$/, '');
  if (!token) return null;
  const idx = token.indexOf('/');
  if (idx === -1) {
    return { package: token, activity: null, component: token };
  }
  const pkg = token.slice(0, idx);
  const rawActivity = token.slice(idx + 1);
  const activity = rawActivity.startsWith('.') ? `${pkg}${rawActivity}` : rawActivity;
  return { package: pkg, activity, component: `${pkg}/${rawActivity}` };
}

/** Try to find the focused window/app from `dumpsys window` (or `... windows`) output. */
function parseFocusedFromWindowDump(dump) {
  if (!dump) return null;

  let m = /mCurrentFocus=Window\{[0-9a-fA-F]+\s+u\d+\s+([^}]+)\}/.exec(dump);
  if (m) return splitComponent(m[1]);

  m = /mFocusedApp=ActivityRecord\{[0-9a-fA-F]+\s+u\d+\s+([^\s}]+)/.exec(dump);
  if (m) return splitComponent(m[1]);

  return null;
}

/** Try to find the resumed activity from `dumpsys activity activities` output. */
function parseFocusedFromActivityDump(dump) {
  if (!dump) return null;

  let m = /mResumedActivity:\s*ActivityRecord\{[0-9a-fA-F]+\s+u\d+\s+([^\s}]+)/.exec(dump);
  if (!m) m = /topResumedActivity=ActivityRecord\{[0-9a-fA-F]+\s+u\d+\s+([^\s}]+)/.exec(dump);
  if (!m) m = /ResumedActivity:\s*ActivityRecord\{[0-9a-fA-F]+\s+u\d+\s+([^\s}]+)/.exec(dump);
  if (!m) return null;

  return splitComponent(m[1]);
}

const PLAYBACK_STATES = {
  0: 'NONE',
  1: 'STOPPED',
  2: 'PAUSED',
  3: 'PLAYING',
  4: 'FAST_FORWARDING',
  5: 'REWINDING',
  6: 'BUFFERING',
  7: 'ERROR',
  8: 'CONNECTING',
  9: 'SKIPPING_TO_PREVIOUS',
  10: 'SKIPPING_TO_NEXT',
  11: 'SKIPPING_TO_QUEUE_ITEM',
};

function playbackStateLabel(code) {
  return PLAYBACK_STATES[code] || `UNKNOWN(${code})`;
}

/** Pull every {package, state} pair out of a `dumpsys media_session` dump. */
function parseMediaSessions(dump) {
  if (!dump) return [];
  const sessions = [];
  const re = /package=([a-zA-Z0-9_.]+)[\s\S]*?state=PlaybackState\s*\{state=(-?\d+)/g;
  let m = re.exec(dump);
  while (m !== null) {
    const stateCode = Number(m[2]);
    sessions.push({ package: m[1], stateCode, state: playbackStateLabel(stateCode) });
    m = re.exec(dump);
  }
  return sessions;
}

/**
 * Choose the most relevant session to report: an actively PLAYING one
 * first, then one belonging to the currently focused app, then whatever
 * was found first.
 */
function pickActiveMediaSession(sessions, focusedPackage) {
  if (!sessions || sessions.length === 0) return null;
  const playing = sessions.find((s) => s.stateCode === 3);
  if (playing) return playing;
  if (focusedPackage) {
    const matching = sessions.find((s) => s.package === focusedPackage);
    if (matching) return matching;
  }
  return sessions[0];
}

module.exports = {
  splitComponent,
  parseFocusedFromWindowDump,
  parseFocusedFromActivityDump,
  parseMediaSessions,
  pickActiveMediaSession,
  playbackStateLabel,
  PLAYBACK_STATES,
};
