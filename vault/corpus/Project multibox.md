[[Meridian]] [[Mission control]]

# Project multibox

Sources in `C:/Users/thoma/Documents/wolc/multibox`:
- README.md

## README.md

# WoW Forever Multibox

A small Windows helper for running several WoW Forever clients on one PC:
launches them, tiles their windows on a monitor, labels each window
(`WoW 1`, `WoW 2`, ...), and gives you global hotkeys to swap focus fast.

## The one-account caveat

A single WoW **license** can only have one character online at a time — a
second login kicks the first. What works on one Battle.net account is
several WoW licenses (WoW1, WoW2, ... — up to 8 per Battle.net). Each client
logs in with the same Battle.net email/password and picks a different
license at the account-select step, so all your characters stay under one
login. If Forever refuses to keep two licenses of one Battle.net login
online (a beta quirk some players hit), the licenses need separate
Battle.net logins instead.

## Rules — what this does and doesn't do

- **Allowed:** running several clients at once and playing each by hand.
- **Banned:** mirroring one keypress to several clients, in software or
  hardware, and anything that automates play.

This tool only launches, arranges, and focuses windows. It never sends
input to a game client. Don't add AutoHotkey-style key cloning on top…

<!-- related -->
## Related
- [[Devin sessions 2026-11]]
- [[Project sas-geo-intelligence]]
- [[Devin sessions 2026-09 pt80]]
- [[Mission control]]
- [[Meridian]]
