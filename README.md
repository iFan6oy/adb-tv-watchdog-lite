# adb-tv-watchdog-lite

A tiny watchdog for Android TV and Fire TV devices over network adb: what's
focused, what's playing, is it alive. The debugging tool I wished existed
when I was chasing "why did the app on the TV freeze" without a monitor
plugged into it.

It shells out to your existing `adb` binary. No SDK bundling, no heavy
dependencies, just a thin wrapper that parses the `dumpsys` output you'd
otherwise be grepping by hand.

## What it does

- **connect** - runs `adb connect` against a target and tells you plainly
  whether it worked.
- **status** - one snapshot: focused app/activity, foreground media
  playback state, network reachability, and device model.
- **watch** - polls `status` on an interval and prints one compact,
  greppable line per cycle, flagging exactly which fields changed since
  the last check.
- **logcat** - tails logcat filtered to tags you pass in on the command
  line. There is no built-in tag list, you always choose what to watch.

## Install

Requires Node.js 16 or newer and the Android platform-tools `adb` binary
on your `PATH` (or point at it with `--adb-path`).

```bash
npm install -g adb-tv-watchdog-lite
```

Or run it without installing:

```bash
npx adb-tv-watchdog-lite status 192.168.1.50:5555
```

Working on the tool itself? Clone it and link it locally:

```bash
git clone <your-fork-url>
cd adb-tv-watchdog-lite
npm link
```

## adb setup (one time, per device)

Android TV and Fire TV devices need ADB debugging turned on before any of
this works:

1. On the device: open **Settings > Device Preferences > About** (the
   exact path varies by device) and tap the build number a few times to
   unlock Developer Options.
2. Go into **Developer Options** and turn on **USB debugging** (some
   devices also expose a separate **Network debugging** toggle, turn that
   on too if you see it).
3. Connect the device to your computer over USB once and run:
   ```bash
   adb tcpip 5555
   ```
   This tells the device to also listen for adb over Wi-Fi on port 5555.
   After that you can unplug the USB cable.
4. Find the device's IP address (usually under **Settings > Network** on
   Android TV / Fire TV builds) and connect:
   ```bash
   adb-tv-watchdog connect 192.168.1.50:5555
   ```
   Accept the "Allow debugging" prompt on the TV screen the first time.

From here on, `192.168.1.50:5555` (swap in your device's real IP) is your
`<target>` for every command below.

## Usage

```bash
adb-tv-watchdog connect <target>
adb-tv-watchdog status  <target> [--json]
adb-tv-watchdog watch   <target> [--interval <seconds>] [--once] [--json]
adb-tv-watchdog logcat  <target> <tag> [tag...] [--level V|D|I|W|E]
```

`<target>` is either a network address (`host:port`, e.g.
`192.168.1.50:5555`) or an adb serial (USB serial, `emulator-5554`, etc).
For `status`, `watch`, and `logcat`, if `<target>` looks like `host:port`
the tool quietly runs `adb connect` first so you don't have to remember to
do it yourself. Pass `--no-auto-connect` to skip that.

### Connect

```bash
$ adb-tv-watchdog connect 192.168.1.50:5555
Connected to 192.168.1.50:5555.
```

### Status

```bash
$ adb-tv-watchdog status 192.168.1.50:5555
Target:      192.168.1.50:5555
Network:     up
ADB state:   device
Device:      unknown unknown
Focused app: com.example.launcher/.MainActivity
Media:       PLAYING:com.example.player
Checked at:  2026-01-01T00:00:00.000Z
```

(Device manufacturer/model, focused app, and media package will reflect
whatever is actually running on your device, this is just the shape of
the output.)

Add `--json` for a single JSON object instead, handy for piping into
`jq` or logging somewhere.

### Watch

```bash
$ adb-tv-watchdog watch 192.168.1.50:5555 --interval 10
ts=2026-01-01T00:00:00.000Z target=192.168.1.50:5555 net=up adb=device device="unknown unknown" focus=com.example.launcher/.MainActivity media=none changed=initial
ts=2026-01-01T00:00:10.000Z target=192.168.1.50:5555 net=up adb=device device="unknown unknown" focus=com.example.player/.PlaybackActivity media=PLAYING:com.example.player changed=focus,media
```

Every cycle prints one line. The trailing `changed=` field lists exactly
which fields flipped since the previous cycle (or `-` if nothing did), so
you can grep for `changed=` to find the moments that matter instead of
reading a scrolling wall of identical lines. Ctrl+C to stop. `--once`
runs a single cycle and exits, useful in scripts. `--json` prints JSON
Lines instead (one JSON object per line).

### Logcat

```bash
$ adb-tv-watchdog logcat 192.168.1.50:5555 MyAppTag PlaybackEngine
```

Tags are always supplied by you, there is no default tag list baked into
the tool. `--level` sets the minimum priority per tag (`V`erbose,
`D`ebug, `I`nfo, `W`arn, `E`rror), default `V`.

## Options

| Flag | Applies to | Meaning |
|---|---|---|
| `--adb-path <path>` | all | Path or command name for the adb binary. Default `adb` (resolved from `PATH`). |
| `--interval <seconds>` | watch | Poll interval. Default `5`. |
| `--once` | watch | Run a single cycle and exit. |
| `--json` | status, watch | JSON output (JSON Lines for watch). |
| `--no-auto-connect` | status, watch, logcat | Skip the automatic `adb connect` for `host:port` targets. |
| `--level <V\|D\|I\|W\|E>` | logcat | Minimum log priority per tag. Default `V`. |
| `-h`, `--help` | all | Show usage. |
| `-v`, `--version` | all | Show the installed version. |

## How it works

Everything shells out to the `adb` binary already on your machine,
adb-tv-watchdog-lite doesn't bundle or replace it:

- **Focused app** comes from parsing `dumpsys window windows` (falling
  back to `dumpsys window` and then `dumpsys activity activities`
  depending on what your platform version returns) for the current
  focus record.
- **Media playback state** comes from parsing `dumpsys media_session`
  for an active `PlaybackState`, preferring a session that's actively
  `PLAYING` over ones that are paused or idle.
- **Network reachability** is a raw TCP connect attempt to the target's
  host and port, independent of adb's own connection state, so you can
  tell "device is powered off or off the network" apart from "device is
  reachable but adb hasn't authorized this computer yet."
- **Device model** comes from `getprop ro.product.manufacturer` and
  `ro.product.model`.

None of this depends on any specific app, package name, or device model,
it's generic dumpsys parsing that should work on any Android TV or Fire
TV device with debugging enabled.

## Limitations

- `dumpsys` output format has drifted across Android versions before and
  will again. The parsers try a couple of known field names as
  fallbacks, but if a manufacturer skin renames things enough, a field
  can come back `unknown`.
- This is the "lite" version: one device at a time, no daemon, no
  persistence, no dashboard. It prints to stdout and gets out of your
  way.

## License

MIT, see [LICENSE](LICENSE).
