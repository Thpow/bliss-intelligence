# Unified live-cutover promotion decision packet

Status: **prepared — not signed, not approved, not promoted**

This packet is the required written operator decision surface before any future migration of execution authority. Its existence does not approve live-cutover, enable autonomy, move broker mutation authority, or weaken the current boundary: **WWV live runtime remains the sole broker mutation authority**.

## Decision requested eventually

Choose exactly one:

1. **Do not promote** — keep federated operation with WWV as sole broker writer and Bliss as unified inspection/evidence/control-rehearsal surface.
2. **Promote limited control plane only** — allow unified control of non-broker observability/backup/cockpit processes after explicit approval; broker mutation remains in WWV.
3. **Promote execution control-plane migration** — move broker mutation authority only during a market-closed rehearsed window, with exact rollback ownership and no blind liquidation on truth failure.

No option is selected by this document.

## Evidence required before signature

The operator packet must link or attach fresh artifacts showing all of the following:

- exactly one current broker mutation authority;
- broker connected and portfolio read complete;
- open positions, working orders, registry state, order lineage, and exit heartbeats reconciled exactly;
- unified dashboard verification passing with no secret-like payload keys;
- embedded/read-only WWV boundary passing, including POST 405 and mutation-path 403;
- shadow restore passing from a fresh production backup;
- parallel soak passing with no critical mismatch;
- control-plane mailbox/orchestration research/evidence tasks rehearsed without broker mutation;
- signed execution intents validated with ownership generation, idempotency, expiry, signature, tamper, and duplicate negative cases;
- uncertain mutation outcome rehearsal proving explicit unknown state and `no-blind-liquidation`;
- scratch process-control rehearsal proving exact argv validation, adoption, clean stop, crash detection, stale-generation fencing, correct-generation restart, and final stop;
- artifact writer/entry automation still disabled unless separately authorized;
- rollback plan tested or rehearsed;
- market-closed timing window confirmed.

## Required explicit statements before promotion

The signer must write, in their own words or by explicit checkbox:

- I understand active-cash risk instructions do not waive sizing, truth, reconciliation, or evidence gates.
- I understand scanner/theory/quant outputs are evidence and not order authority.
- I understand a failed control plane must freeze new risk rather than blind-liquidate positions.
- I understand exactly one broker writer is mandatory and duplicate writers are a hard stop.
- I understand automation enablement is a separate decision from dashboard migration.

## Rollback owner and trigger

Rollback owner before promotion: `wwv-live-runtime`.

Mandatory rollback triggers:

- broker disconnected or portfolio read incomplete;
- uncertain mutation outcome that cannot be reconciled;
- duplicate broker writer detected;
- artifact/evidence stream torn or divergent without clean reconciliation;
- positions/orders/registry mismatch;
- missing exit heartbeat for open risk;
- operator revokes promotion.

Rollback action: freeze new control-plane mutations, keep or restore prior WWV runtime as sole writer, preserve unified evidence diagnostically, and never blind liquidate solely because control-plane truth failed.

## Signoff

Operator name/handle: ______________________

Decision selected: ______________________

Signed at UTC: ______________________

Scope approved: ______________________

Expiry/rollback review at UTC: ______________________

Notes/constraints:

```text
No constraints recorded yet.
```
