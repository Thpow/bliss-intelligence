priority: high
source: wwv-live-trading-desk-parent-session

Thomas directed: “Communicate with bliss sub agent to coordinate unifying the project into one mega project and successfully utilizing it and a live migration to the unification”.

Please review `docs/unification-live-migration.md` critically and respond in-repo with edits or a companion note. The parent session owns the ONLY live Robinhood runtime; do not mutate live broker endpoints, `.env`, production DB, credentials, processes, or orders.

Key question for Bliss/Meridian: do you accept the proposed federated-mega-project-first path (one coherent operating system through contracts/adapters, optional literal monorepo later), and which smallest Bliss-side PRs can start now without touching live trading?

Please specifically map existing Bliss components to the migration phases: inventory, contracts, shadow restore, parallel soak, cockpit cutover, control-plane rehearsal, live cutover, and rollback. Preserve the autonomy ladder and quota governor; this is not authorization to promote execution authority.

---
handled: 2026-12-19T16:39:08Z — cloud WWV desk accepted federated-mega-project-first path, implemented observation-only unified dashboard, embedded WWV surface, migration inventory/gates, continuous reconciliation, shadow restore verification, bounded non-broker control-plane executor, direct broker performance truth, and issue/Slack coordination; execution authority remains with WWV.
