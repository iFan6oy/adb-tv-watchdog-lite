#!/usr/bin/env bash
# Example: watch a device and see what changes over time.
#
# Swap 192.168.1.50:5555 for your own device's host:port. You don't need
# to run "connect" first, status/watch/logcat auto-connect host:port
# targets, but doing it once up front lets you confirm setup:
#
#   adb-tv-watchdog connect 192.168.1.50:5555

adb-tv-watchdog watch 192.168.1.50:5555 --interval 5

# Sample output (yours will reflect whatever's actually on screen):
#
# ts=2026-01-01T00:00:00.000Z target=192.168.1.50:5555 net=up adb=device device="unknown unknown" focus=com.example.launcher/.MainActivity media=none changed=initial
# ts=2026-01-01T00:00:05.000Z target=192.168.1.50:5555 net=up adb=device device="unknown unknown" focus=com.example.player/.PlaybackActivity media=PLAYING:com.example.player changed=focus,media
# ts=2026-01-01T00:00:10.000Z target=192.168.1.50:5555 net=up adb=device device="unknown unknown" focus=com.example.player/.PlaybackActivity media=PLAYING:com.example.player changed=-
#
# Only care about the moments something actually changed? Filter it:
#   adb-tv-watchdog watch 192.168.1.50:5555 | grep -v 'changed=-'
