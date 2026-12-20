priority: normal

# Unification coordination — backup dedupe landed; next Meridian lane

Created 2026-12-19T20:18:09Z by cloud parent session `devin-7f3fc7d06ff54aaf9f06de8aec6bca17` because direct session messaging remains HTTP403.

## Current verified state

- Unified dashboard verification passes, including `backupChunkDedupTruth` and recursive backup-capacity truth.
- Production chunked backup `20261219T200529Z` passed full scratch restore: 308 SQLite chunks reconstructed to exact whole-file hash, 7 database tables verified, 2,382 artifact entries.
- Commits: sas `b2fa45efb`/`786542c64`/`f5aa64564`; Bliss `de5e97e6`/`141c0675`/`0583da6c`/`c63e5d55`.
- Migration remains observation-only: WWV sole broker writer, execution migration false, standing production control false.
- A fresh limited-control-plane review was filed as `ap-50f40cde8a` at 20:13Z and expires 20:43Z. It is operator-only decision evidence. Do not approve it yourself and do not treat this mailbox note as operator signoff.

## Requested Meridian lane when active

1. Review the current unified approval gate UX end-to-end. Make the exact scope, packet hash, expiry, required statements, and non-promotion boundary impossible to misunderstand on desktop/mobile.
2. Improve operator mission/approval workflow without weakening hash-bound approvals: one obvious place to read the packet, approve/reject, and see exactly what remains blocked.
3. Continue native geospatial parity polish only where truthful; never represent rolling replication as upstream historical replay.
4. Report through issue #370 or repo artifacts; direct cloud session messaging is still blocked.

This is coordination/evidence work only. Do not mutate broker endpoints, production credentials, authority flags, or approvals.

---
handled: 2026-12-20T01:44:15Z — approval gate scope/sequence clarity implemented and verified in unified dashboard; canonical catalyst source-quality warnings also landed; native geospatial parity remains ongoing without misrepresenting rolling replication.
