'use strict';

const pkg = require('../package.json');
const { runConnect, connectQuiet, handleAdbError } = require('./commands/connect');
const { gatherStatus } = require('./commands/status');
const { runWatch } = require('./commands/watch');
const { runLogcat } = require('./commands/logcat');
const { toBlock } = require('./format');
const { parseHostPort } = require('./net-check');

const HELP = `adb-tv-watchdog - a tiny watchdog for Android TV / Fire TV over adb

Usage:
  adb-tv-watchdog connect <target> [options]
  adb-tv-watchdog status  <target> [options]
  adb-tv-watchdog watch   <target> [options]
  adb-tv-watchdog logcat  <target> <tag> [tag...] [options]
  adb-tv-watchdog help
  adb-tv-watchdog version

<target> is a network address (host:port, e.g. 192.168.1.50:5555) or an
adb serial (e.g. a USB serial, or emulator-5554).

Commands:
  connect   Run "adb connect" against the target and report the result.
  status    Print one status snapshot: focused app, media playback state,
            network reachability, and device model.
  watch     Poll status on an interval and print one compact line per
            cycle, flagging which fields changed since the last cycle.
  logcat    Tail logcat filtered to the tags you pass in. Tags are
            required, there is no default tag list.

Options:
  --adb-path <path>      Path or command name for the adb binary.
                          Default: "adb" (resolved from PATH).
  --interval <seconds>   Poll interval for "watch". Default: 5.
  --once                 Run "watch" for a single cycle then exit.
  --json                 Print status/watch output as JSON (JSON Lines
                          for watch) instead of text.
  --no-auto-connect      For status/watch/logcat, do not attempt a quiet
                          "adb connect" first when <target> looks like
                          host:port.
  --level <V|D|I|W|E>    Minimum log level per tag for "logcat".
                          Default: V (verbose).
  -h, --help              Show this help.
  -v, --version           Show the installed version.

Examples:
  adb-tv-watchdog connect 192.168.1.50:5555
  adb-tv-watchdog status 192.168.1.50:5555
  adb-tv-watchdog watch 192.168.1.50:5555 --interval 10
  adb-tv-watchdog logcat 192.168.1.50:5555 MyAppTag AnotherTag
`;

function parseArgs(argv) {
  const args = { command: null, target: null, tags: [], options: { interval: 5, level: 'V' } };
  const positional = [];
  let i = 0;

  while (i < argv.length) {
    const arg = argv[i];
    switch (arg) {
      case '--adb-path':
        args.options.adbPath = argv[++i];
        break;
      case '--interval':
        args.options.interval = Number(argv[++i]);
        break;
      case '--once':
        args.options.once = true;
        break;
      case '--json':
        args.options.json = true;
        break;
      case '--no-auto-connect':
        args.options.noAutoConnect = true;
        break;
      case '--level':
        args.options.level = (argv[++i] || 'V').toUpperCase();
        break;
      case '-h':
      case '--help':
        args.options.help = true;
        break;
      case '-v':
      case '--version':
        args.options.version = true;
        break;
      default:
        positional.push(arg);
    }
    i += 1;
  }

  if (positional.length > 0) args.command = positional[0];
  if (positional.length > 1) args.target = positional[1];
  if (positional.length > 2) args.tags = positional.slice(2);

  return args;
}

/** Quietly `adb connect` first when the target looks like host:port. Best-effort. */
async function maybeAutoConnect(adbPath, target, options) {
  if (options.noAutoConnect) return;
  if (!parseHostPort(target)) return;
  await connectQuiet(adbPath, target);
}

async function main(argv) {
  const { command, target, tags, options } = parseArgs(argv);

  if (options.version || command === 'version') {
    console.log(pkg.version);
    return;
  }
  if (options.help || command === 'help' || !command) {
    console.log(HELP);
    return;
  }

  const adbPath = options.adbPath || 'adb';
  const needsTarget = ['status', 'watch', 'logcat', 'connect'].includes(command);

  if (needsTarget && !target) {
    console.error(`Missing <target> for "${command}". See --help.`);
    process.exitCode = 1;
    return;
  }

  switch (command) {
    case 'connect': {
      await runConnect(adbPath, target);
      break;
    }
    case 'status': {
      await maybeAutoConnect(adbPath, target, options);
      try {
        const status = await gatherStatus(adbPath, target);
        console.log(options.json ? JSON.stringify(status) : toBlock(status));
      } catch (err) {
        handleAdbError(err, target);
      }
      break;
    }
    case 'watch': {
      await maybeAutoConnect(adbPath, target, options);
      await runWatch(adbPath, target, options);
      break;
    }
    case 'logcat': {
      await maybeAutoConnect(adbPath, target, options);
      await runLogcat(adbPath, target, tags, options);
      break;
    }
    default: {
      console.error(`Unknown command "${command}". See --help.`);
      process.exitCode = 1;
    }
  }
}

module.exports = { main, parseArgs, HELP };
