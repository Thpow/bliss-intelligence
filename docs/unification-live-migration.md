# WWV + Bliss unification and live migration runbook

Status: coordination draft written 2026-12-19T06:01:32Z by the live trading-desk parent session for Bliss/Meridian review.

## Operator objective

Thomas directed: “Communicate with bliss sub agent to coordinate unifying the project into one mega project and successfully utilizing it and a live migration to the unification”.

## Interpretation

The mega project is one coherent operating system, not a risky big-bang rewrite:

- one operator cockpit for earth/intelligence/trading/evidence/outlets;
- one contract-tested evidence plane;
- one unified ledger and replay/attribution path;
- one orchestration/mailbox/approval model;
- exactly one broker mutation authority at every instant;
- critical loops independent of any agent session.

Repo unification and runtime unification are separate. Do not physically merge repositories before runtime interoperability is proven. The first migration target is a federated mega-project controlled from Bliss, with sas-geo-intelligence as the execution/earth substrate and Bliss as evidence/orchestration/cockpit. A later literal monorepo can be considered only after the unified runtime has completed a reversible shadow migration.

## Non-negotiable safety boundary

1. The cloud WWV runtime is currently the only live Robinhood runtime.
2. WWV/sas remains operational primary for broker truth, portfolio reconstruction, exits, and any agent-directed order mutation until a rehearsed cutover explicitly transfers that ownership.
3. Bliss/Meridian remains analytical mirror, evidence, replay, orchestration, and operator cockpit unless deliberately promoted.
4. No unification step may mutate live broker endpoints, `.env`, OAuth/token state, production Postgres, credentials, processes, or orders.
5. Never run two live broker writers. Artifact/event replication is observation-only until promotion.
6. Autonomy remains off unless the operator deliberately changes policy outside this migration.
7. Migration must be reversible at every phase; failed verification means stop, preserve evidence, and roll back control-plane ownership only — never blind liquidate positions.

## Target ownership matrix

| Concern | During migration | End state |
|---|---|---|
| Broker auth/session/token | WWV runtime only | Unified execution service derived from WWV, still single-writer |
| Portfolio truth reconstruction | WWV broker runtime | Same execution service, contract-tested |
| Exit engine | Existing WWV runtime | Same service supervised by unified runtime stack |
| Entry permission/risk gates | WWV desk/registry | Unified risk-control plane calling the same deterministic gates |
| Evidence/artifacts/replay | Parallel shadow | Bliss-owned sealed analytical evidence plane |
| Market/entity/geospatial ingestion | WWV ingestion | WWV ingestion module inside unified stack |
| Research/vault/memory | Bliss Meridian | Bliss Meridian |
| Operator cockpit | Parallel: WWV AI + Bliss | Unified Bliss cockpit embedding WWV earth/trading surfaces |
| Orchestration/mailbox | Parallel coordination | Bliss mailbox/approval/control plane |
| Ledger/attribution | Shadow compare | Unified ledger fed by contract-validated execution artifacts |

## Architecture decision to review

Recommended path: **federated mega-project first, optional literal monorepo later**.

Why:

- the repos have incompatible languages, licensing/upstream constraints, and different operational tempos;
- existing integration already works through contracts/adapters rather than shared code ownership;
- moving code does not prove runtime safety;
- a strangler migration can deliver one operator-visible system without a destructive repository merge.

Proposed logical architecture:

```text
Bliss unified control plane
  mailbox/approvals/jobs/outlets/vault/evidence/ledger/replay/cockpit
       | signed service APIs + schema-validated events
       v
WWV execution + earth substrate
  ingest/entity model/globe/Postgres/registry/broker truth/exit engine
       | append-only artifacts/read-only status APIs
       v
Unified evidence plane
  sealed artifacts, journal, ledger, replay, attribution, Edge Lab
```

Implementation seams already present:

- signed wwv service API into Bliss/Atlas/Mindstream;
- desk-sync generated intelligence/performance artifacts;
- underlying-bars/options evidence exports;
- unified ledger and attribution work;
- artifact mirror/mapper fixture work;
- heartbeat watchdog and compose runtime stack.

## Migration phases

### Phase 0 — freeze authority and inventory truth

Gate: complete machine-readable inventory before any runtime change.

Required outputs:

- owner matrix for every process, port, database, volume, credential class, API, artifact, and mutation path;
- exact backup/restore inventory for WWV Postgres, chain/evidence SQLite files, journal/research repos, Bliss vault/runtime volumes, artifact stores;
- list of every write-capable path classified as `broker mutation`, `runtime state`, `evidence append`, `derived cache`, or `inspection-only`;
- confirmation that exactly one WWV server and zero unintended broker writers exist.

Rollback: none needed; read-only.

### Phase 1 — contract compatibility and fixtures

Gate: both sides validate the same contracts.

Required outputs:

- versioned schemas or explicit contract docs for execution status, positions, orders, registry theories, artifact stream, desk intelligence, service market-intelligence, heartbeat, backup manifest;
- hostile fixtures for malformed rows, pagination gaps, duplicate rows, stale quotes, torn artifact tails, missing ownership generation, unknown states;
- cross-repo conformance harness that can run without live credentials.

Rollback: delete or ignore fixtures; no production impact.


Status update 2026-12-20T20:07:54Z: the core WWV execution read contracts are now explicitly frozen as v1 in `unification/inventory.v0.json`: execution status, positions, orders, and theory registry. Additive optional fields are permitted; removing/renaming or changing required truth-field types requires a new contract version and consumer rehearsal. The inventory now also freezes non-broker write disposition before live cutover: Bliss analytical writes are native-allowed inside Bliss-owned evidence state; embedded WWV admin/config POSTs are prohibited pre-cutover; manual native data-source activation is explicit-operator-only and not a general admin-write precedent; the bounded control plane remains exact-approval/hash-bound; broker, credential, OAuth/token, registry, production-database, autonomy, exit, and order authority writes remain prohibited. This closes the ambiguity between “observation-only migration” and legitimate non-broker operator/control features without moving execution authority.

### Phase 2 — backup and shadow restore rehearsal

Gate: restoration produces byte/accounting-equivalent evidence without using production as the test harness.

Required outputs:

- production backup through safe database-aware mechanisms;
- restore into scratch Postgres/SQLite/vault volumes;
- hash/count/manifest comparison;
- proof that restored WWV evidence is not treated as live authority merely because it exists;
- documented restore timing and failure modes.

Rollback: destroy scratch resources only.

### Phase 3 — parallel unified stack, observation-only

Gate: unified stack consumes production-equivalent inputs but cannot write broker state.

Required outputs:

- unified compose/process supervision with separate ports/volumes;
- WWV execution runtime still the only broker mutation path;
- Bliss reads through signed/read-only/service/export adapters;
- Mindstream, desk-sync, entity, ledger, artifact-mirror, and cockpit rows flowing;
- automatic reconciliation report comparing positions/order counts/working orders/autonomy/connection state against WWV truth;
- explicit unknown/stale/missing states, never zero/false precision.

Minimum soak proposal: 7 consecutive days with no critical reconciliation mismatch, including at least one regular market session and one restart drill. This is a gate to review, not automatic promotion.

Rollback: stop unified stack; existing live WWV remains untouched.

### Phase 4 — operator cockpit cutover, not execution cutover

Gate: Thomas can use the unified cockpit as primary inspection while execution remains in WWV.

Required outputs:

- unified cockpit shows live positions, armed registry theories, order mutations truthfully, journal/evidence, earth/entity layers, risk state, trigger distance, backups, and process health;
- no stale legacy accounting such as filled historical orders being labeled open exposure;
- deep links/embedded WWV views where native reimplementation is not yet truthful;
- operator signoff that the interface is useful enough to be primary.

Rollback: use existing WWV interface directly; no execution impact.

### Phase 5 — control-plane migration rehearsal

Gate: mailbox/approval/research/evidence workflows operate in unified form while execution is still explicitly delegated to WWV.

Required outputs:

- mailbox/approval/orchestration can create research/evidence tasks without touching broker mutation;
- WWV execution commands, if any, are represented as signed intents with idempotency and ownership generation;
- kill switch and ownership fencing rehearsed;
- crash/restart/fault-injection evidence, including torn artifacts and uncertain mutation outcomes;
- written operator promotion decision.

Rollback: disable unified control plane; existing WWV desk continues.

Current rehearsal evidence, still fixture-only and non-promoting: the shadow adapter now rehearses refresh/backup plus mailbox/orchestration creation of research/evidence tasks without broker mutation; signed execution-intent fixtures cover ownership fencing, stale generations, idempotent restart semantics, expiry, tampered signatures/commands, torn-artifact quarantine, uncertain mutation outcomes with no-blind-liquidation, and a valid autonomy-off kill-switch intent. Zero fixture commands execute. Implemented since the first rehearsal: a real operator approval flow now exists through the sealed `migration-cutover` approval kind, exact limited-control-plane/execution-control-plane action references, thirty-minute expiry, corpus-sealed decisions, and a visible filing surface in the unified dashboard. A bounded production executor also exists for non-broker mailbox/evidence orchestration (`create-research-task`, `create-evidence-task`, fixed-path `export-backup`, bounded `refresh-desk-snapshot`, whitelisted compressed `rotate-log`, and exact-argv `restart-observational-watcher` for only the unification desk-sync watcher): it requires `mode=live`, exact target ownership, an unexpired matching limited-control-plane approval bound to the SHA-256 of the exact decision packet, durable idempotency, forbidden-mutation scanning, and sealed corpus audit before it writes a mailbox task, starts the fixed-path backup export, writes a fixed non-broker desk-sync refresh request and observes a newer snapshot manifest, compresses/truncates a whitelisted observability log, or restarts the one exact non-broker desk-sync watcher after ownership/duplicate fencing and fresh-manifest verification. Backup export is additionally rate-limited to one successful execution per hour, snapshot refresh is rate-limited to one successful execution per minute, log rotation is rate-limited per whitelisted log, and watcher restart is rate-limited, uses no operator-controlled command arguments, and reports timeout as uncertain because partial artifacts may exist. When a valid limited approval exists, the unified dashboard exposes explicit bounded research/evidence/backup/refresh/log-rotation/watcher-restart buttons that call this executor; without one, those controls are disabled. It is deliberately not a broker/order/broad-process executor; the only production process action is the single exact non-broker desk-sync watcher restart enumerated above. Missing before broader promotion: written operator signoff. The in-scope non-broker production executor actions are now implemented with the same approval boundary; cockpit self-restart is deliberately out of scope because a process cannot reliably attest to its own restart in the same request lifecycle. Filing or approving a review still does not promote authority by itself. Scratch process-control rehearsal now covers real start/adopt/stop/crash/restart behavior with exact argv validation, ownership fencing, stale-generation rejection, and no production control; it remains fixture/scratch evidence rather than authority over production services.

### Phase 6 — live cutover window

Use a market-closed maintenance window. Do not cut over during open options hours unless an emergency requires it.

Sequence:

1. Backup production and record hashes/counts.
2. Freeze new entries; exits remain active.
3. Verify zero unexpected working orders or explicitly inventory them.
4. Stop/disable any duplicate candidate broker writer.
5. Start unified runtime with WWV-derived execution service as the sole mutation authority.
6. Verify broker connected, autonomy setting unchanged, portfolio read complete, open position reconstruction exact, exit heartbeats fresh, registry state exact, and zero unmanaged/uncertain rows.
7. Run read-only reconciliation for a bounded soak.
8. Only then unfreeze agent-directed operations.

Rollback:

1. Freeze new control-plane mutations.
2. Keep/restart prior WWV runtime as sole writer.
3. Preserve unified-side evidence as diagnostic only.
4. Do not blind liquidate open positions solely because control-plane truth failed.

### Phase 7 — optional literal monorepo evaluation

Only after operational unification is stable, decide whether physical repo unification is still valuable.

Evaluation criteria:

- preserved history and license boundaries;
- independent release/versioning needs;
- CI cost and build complexity;
- upstream fork divergence;
- whether a manifest/versioned federated workspace already delivers the operator value.

Do not use repository migration as a substitute for runtime evidence.

## Immediate Bliss-side implementation backlog

1. Build `unification/inventory` machine-readable ownership matrix seeded from `docs/runtime-stack.md` and this runbook.
2. Build a migration rehearsal harness that creates scratch volumes, restores fixture/prod-like evidence, and emits a signed verification report.
3. Extend contract validation to execution status/positions/orders/registry/artifact-stream shapes with hostile rows.
4. Build a reconciliation report comparing Bliss-visible execution state to WWV truth: connection, autonomy, positions, spreads, working orders, unmanaged/uncertain rows, exit heartbeats.
5. Surface explicit migration state in the cockpit: `not-started`, `inventory`, `contracts`, `shadow-restore`, `parallel-soak`, `cockpit-cutover`, `control-plane-rehearsal`, `live-cutover`, `rollback`.
6. Review artifact mirror/mapper branches against the contract gate before any promotion.

## Immediate WWV-side inputs needed

1. Exact current authoritative execution/status/positions/orders/registry API examples with field semantics.
2. Backup manifest format and restore instructions for cloud Postgres/SQLite/evidence/journal state.
3. Artifact writer/current promotion gates and known hostile-test gaps.
4. Current process supervisor/heartbeat topology and exactly-one-server verification method.
5. Written confirmation of which APIs are safe read-only service surfaces versus credentialed/internal mutation surfaces.

## Coordination requested from Bliss/Meridian

Please review this runbook critically and respond in the repo with either edits or a companion note covering:

- whether federated-mega-project-first is accepted or rejected;
- missing safety gates;
- which existing Bliss components already satisfy each phase;
- smallest concrete PRs that can begin now without touching live trading;
- any conflict with the autonomy ladder or quota governor.

This document is a coordination draft, not authorization to migrate or promote execution authority.


## Unified dashboard objective amendment — 2026-12-19

Thomas clarified the target: migrate to **one unified live dashboard** that leverages all relevant WWV and Bliss features with **no compromise** between the ideal combination. The migration therefore is not merely “Bliss displays a few WWV cards.” The operator end-state is a single cockpit combining:

- WWV broker/trading truth, geospatial intelligence, market intelligence, theories, risk, scanner/quant evidence, backup/watcher continuity;
- Bliss evidence replay, artifact vault, Mind/memory, orchestration, approvals, outlets, migration/control-plane surfaces;
- explicit authority boundaries and rollback evidence.

`unification/dashboard-inventory.v0.json` is the machine-checked no-compromise feature inventory. Complex WWV surfaces, especially geospatial intelligence, may be embedded live during strangler migration, but they may not be dropped; native replacement is allowed only after feature parity. Execution/order mutation remains prohibited inside the unified dashboard until the separately rehearsed live-cutover phase.

## 2026-12-19 cockpit-cutover amendment — embedded read-only WWV surface

Thomas narrowed the target again: migrate to one unified live dashboard with all relevant features leveraged and no compromise between the ideal WWV+Bliss combination. The first cockpit-cutover implementation is now live in Bliss at `#unified`:

- WWV trading/portfolio/registry/opportunity/quant/backup/watcher evidence is replicated through credentialed `desk_sync`; Bliss itself remains credential-free.
- The full interactive WWV geospatial interface is embedded through a narrow Bliss reverse proxy. Static assets and approved read-only API GET/HEAD/stream routes are available; all POSTs return 405 and broker mutation paths return 403. The websocket stream is tunneled read-only so live entities/ship/earthquake/intelligence layers work inside the unified dashboard.
- This is an embedded-then-native migration surface. It does not authorize WWV retirement and does not move execution authority. WWV remains the sole broker mutation authority until the separately rehearsed live-cutover phase.
- Realized round-trip attribution and strategy expectancy are visible beside live positions so historical filled orders are not mislabeled as open exposure.

Cockpit-cutover has now passed its machine-verified inspection-surface gates (`runtime/cockpit-cutover-verification.json`, ignored runtime evidence regenerated continuously): positions/reconciliation, armed theories/trigger risk, journal/theory/research search parity, market/geospatial evidence, embedded WWV interactivity, backup/watcher truth, read-only mutation boundaries, visible read-only migration banner, and realized-attribution labeling all pass. This means the unified Bliss dashboard can be treated as the primary **inspection** surface. It does **not** mean execution authority migrated. Migration state is now `control-plane-rehearsal` in progress; WWV remains the sole broker mutation authority until a separately rehearsed and operator-approved live-cutover.



The embedded WWV surface is live and read-only. A Bliss-native bounded globe projection with kind/source/label/time-window filters and lazy read-only entity-detail enrichment, bounded camera-follow for moving replicated entities, a live UTC solar day/night terminator approximation, and bounded aggregate lightweight-index density cells with expandable member drilldown is now also live as the first native parity layer, but full interactive geospatial parity is still future work; the full WWV runtime cannot be retired yet. Market evidence parity now also includes broad crypto positioning, official LPR evidence, and Friday-close weekend macro-futures reopen telemetry as observation-only inputs.

Current broker-truth parity includes replicated buying power, portfolio-read completeness, aggregate defined-risk utilization, per-spread structural max loss/payoff/breakeven/width-capture, working/unmanaged counts, realized attribution, and strict promotion truth. This is inspection evidence only; WWV remains the sole mutation authority.

Native high-severity geospatial alerts now cover the lightweight service index as well as curated detail rows, capped to two per source for operator diversity. Kind toggle counts are explicitly labeled as index counts (`idx`) so upstream coverage is not confused with individual rendered points.

## 2026-12-19 zero-key Atlas service-boundary amendment

A real boundary defect was found and corrected: the cloud cockpit launcher had been inheriting the cross-service HMAC key merely because it copied the shell environment. The launcher now explicitly drops that key before starting Bliss, and continuous verification inspects the running cockpit process as keyless. Atlas acceptance evidence is also continuously refreshed by a supervised read-only watcher; the unified verifier now rejects missing, failing, or twenty-minute-stale scale artifacts rather than relying on a one-time pass. Signed service authentication remains only in the separate sas `desk_sync` evidence producer. That producer performs the signed `/api/service/entities` read, writes bounded observation-only replication files with explicit provenance, and the keyless cockpit consumes those files.

This is the intended federation boundary, not a hidden credential proxy and not vendored ingestion. Native Atlas acceptance now passes on the replicated service sample: 10,000 rendered events, 12,000 bounded signed-service rows, 115k upstream total entity truth, 2,233 layers, and sealed/exactly recallable click evidence. The pass is explicitly bounded: it proves scale and evidence interaction through the service API boundary without cockpit credentials; it does not prove ownership of the full upstream firehose, complete historical replay, or full interactive WWV/Cesium parity.

## 2026-12-20T13:24:54Z unified-default operator-surface amendment

The Bliss cockpit now opens the unified live command dashboard by default when no explicit view hash is provided. Existing specialized Meridian/Bliss views remain available through navigation and direct hashes; this is not feature removal. The change makes the migration reality match the approved inspection-surface posture: the unified evidence cockpit is the primary operator landing surface while WWV remains sole broker mutation authority and the embedded/native WWV surfaces remain read-only pre-cutover. Continuous verification now fails if the default falls back away from Unified.

