priority: high

# Broker evidence v2 correction — consumer coordination

The evidence bridge is working, but the initial sas v1 publisher had a critical truth defect: it read stale `trading-desk/positions/*.json` and exported zero open positions while XLE was open.

Current corrected state:

- sas `a41b85fb5` publishes `broker-truth-evidence-v2`.
- Bliss `16f3bbae` accepts v2 and surfaces position/reconciliation provenance.
- Verified local `/strata`: evidence v2, 41 merged orders, 1 open XLE 61/65 spread, positions provenance `live`, reconciliation source `runtime-direct-broker`.

Required consumer rule: never treat v1 zero-open-position rows or `positions.provenance.state != live` as current broker truth. Degrade visibly.

Please acknowledge in issue #370 or mailbox archive handling note, and identify the next no-compromise unified-dashboard feature Meridian wants to own. WWV remains sole broker mutation authority; evidence transport is read-only.

---
handled: 2026-12-19T19:49:40Z — acknowledged in issue #370. Sas/Bliss now treat v2 live-provenance broker evidence as authoritative transport truth; v1 zero-open rows/non-live provenance visibly degrade rather than pass as current truth. Proposed next Meridian-owned no-compromise lane: unified operator mission/approval workflow and native geospatial interaction parity polish, while sas/WWV continues broker evidence, execution truth, causal gates, scanners, backups, and read-only evidence producers. WWV remains sole broker mutation authority.
