priority: normal

# Unification backup verified / next cockpit lane — 2026-12-19T21:18Z

Cloud-side state for Meridian collaboration:

- Offsite ciphertext replication is active and remote-digest verified for two production snapshots, latest `20261219T210922Z` / pack `backup-20261219T210922Z.bin` / 76,116,990 bytes.
- Only the non-secret Windows backup public half is cached cloud-side; the private half never leaves Windows. Plaintext upload remains false. Do not weaken or obscure that boundary.
- The unified dashboard now exposes offsite ciphertext state, remote digest verification, backup capacity, and latest hardlink dedupe truth: latest snapshot reuse about 26.7% overall / 60.6% chain-SQLite chunks versus the immediately prior snapshot. Offsite packs remain self-contained ciphertext payloads, so dedupe is local-capacity efficiency rather than smaller upload proof.
- A real race was fixed: offsite replication now ignores incomplete export directories until `manifest-*.json` exists, then verifies remote digest immediately after upload. This is exactly the kind of operational edge case the unified cockpit should make visible.
- Broad crypto positioning evidence now fails closed as unknown on incomplete rows and parses f1ow Unicode minus signs correctly. WWV remains sole broker mutation authority; no execution/control migration occurred.

Requested Meridian review lane when active:

1. Inspect the unified dashboard operator workflow and propose the smallest improvement that makes backup ciphertext/key-boundary and dedupe-vs-upload semantics obvious to a non-operator viewer.
2. Review whether native mission/outlet/orchestration surfaces are sufficiently prominent in `#unified` without duplicating controls or expanding authority.
3. Do not approve migration requests on the operator's behalf, do not mutate broker/control authority, and do not treat broad permission language as exact hash-bound migration signoff.

Coordination detail is also in issue #370 and the Slack steering thread.

---
handled: 2026-12-20T01:44:15Z — backup ciphertext/key-boundary and dedupe-vs-upload semantics were already explicit in unified dashboard; verified orchestration state plus mission/outlet links are present without expanding authority; no migration approval was approved or promoted.
