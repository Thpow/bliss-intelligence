# Unified control-plane rehearsal design

Status: pre-freeze design input for Meridian/WWV coordination. This document does **not** start the control-plane-rehearsal phase and does not authorize any production process control or broker mutation.

## Purpose

The unified mega-project needs a narrow operational control plane before any live migration can be contemplated. The control plane is **not** an order router. Its first scope is limited to observational and continuity actions that can be rehearsed safely in shadow mode:

- refresh a desk snapshot;
- export a backup;
- restart an explicitly observational watcher;
- restart the Bliss cockpit process;
- rotate a log.

The initial contracts deliberately exclude broker/order/position/autonomy actions. A control-plane result of `unknown` is an explicit state and must never be collapsed into success or failure.

## Authority boundary

Until a separately approved live-cutover phase:

- WWV remains the only live Robinhood/broker mutation authority.
- Bliss may consume evidence and operate cockpit/evidence surfaces.
- Unified control-plane actions are shadow fixtures or tightly allowlisted observational operations only.
- No control action may mutate broker endpoints, `.env`, production DB rows, credentials, orders, positions, autonomy flags, or exit behavior.
- Truth failure means no new control-plane risk; it never implies blind liquidation or blind process killing.

## Contracts

- `contracts/UnifiedControlPlaneActionRequest.schema.json`
- `contracts/UnifiedControlPlaneActionResult.schema.json`

Safety semantics are enforced by `tools/verify-control-plane-rehearsal.mjs`:

1. Request/result payloads must satisfy contracts.
2. Duplicate request or result ids are rejected.
3. One action has at most one result row in rehearsal semantics.
4. Idempotency keys cannot be reused for different action/target pairs.
5. Execution-state results require `approved` or `not-required` approval state.
6. Success after request expiry is rejected.
7. Failed, unknown, or rolled-back states require explicit error or rollback evidence.
8. Unknown states require evidence references instead of false certainty.
9. Secret/credential/token-like object keys are rejected.
10. Broker/order/position/autonomy-like parameter keys are rejected.
11. Target systems are restricted to `wwv-observability`, `bliss-cockpit`, and `backup-service` during rehearsal.

## Proposed rehearsal sequence

1. **Fixture-only contract rehearsal** — no processes touched; hostile fixtures prove schema and safety rejection behavior. Initial safe fixture: `fixtures/control-plane-rehearsal/basic/` passes `npm run verify:control-plane-rehearsal`.
2. **Shadow adapter rehearsal** — run actions against fake/sparked observational adapters in a scratch directory or scratch service, never production WWV. Initial fixture-only adapter: `npm run rehearse:control-plane-shadow`; it emits deterministic no-process-control results, rejects boundary/approval/expiry violations, and is regression-tested in `tests/control-plane-shadow-adapter.test.mjs`.
3. **Bounded real observational rehearsal** — after Meridian review, permit exactly one low-risk action such as `refresh-desk-snapshot` through an explicit adapter while the existing parent session remains operator-of-record.
4. **Failure rehearsal** — stale responses, duplicate delivery, expired requests, adapter crash, partial output, and unknown process state must all produce explicit non-success states.
5. **Rollback rehearsal** — disable the unified adapter and prove existing WWV/runtime supervision continues without it.

Only after those rehearsals can the migration inventory phase `control-plane-rehearsal` be marked in-progress. It cannot pass while direct live broker mutation actions exist in the action enum, while secret-bearing env/config keys are present in the control plane, or while unknown process states are retried blindly.

## Open coordination questions for Meridian

- Should the eventual control-plane adapter live in Bliss, in WWV as a service endpoint, or as a separate small supervisor service?
- Which observational action should be first: refresh desk snapshot, backup export, or watcher restart?
- Should approval state be local-only initially, or mirrored into the Meridian approval corpus?
- What evidence granularity is required for process-control audit without leaking command lines, paths, or environment details?
