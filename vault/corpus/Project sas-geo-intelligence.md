[[Meridian]] [[Mission control]]

# Project sas-geo-intelligence

Sources in `C:/Users/thoma/Documents/wolc/sas-geo-intelligence`:
- README.md
- AGENTS.md
- docs/agent-onboarding.md
- docs/agentic-trader-workspace-plan.md
- docs/bls-design-system.md
- docs/community-playbook.md
- docs/data-source-ecosystem.md
- docs/env-reference.md
- docs/live-trading-setup.md
- docs/local-parallel-sessions.md
- docs/local-setup.md
- docs/parallel-coordination.md
- docs/parity-plan.md
- docs/secret-redaction-audit.md
- docs/self-hosting.md
- docs/threat-model.md
- docs/translation-status.md
- docs/upstream-inventory.md
- trading-desk/theories/T-2026-001.md
- trading-desk/theories/T-2026-002.md
- trading-desk/theories/T-2026-003.md
- trading-desk/theories/T-2026-004.md
- trading-desk/theories/T-2026-005.md
- trading-desk/theories/TEMPLATE.md
- trading-desk/intelligence/latest.md

## README.md

# BLS® Geo Intelligence

Enterprise geospatial intelligence and analytics platform — a BLS-inspired derivative of the Rust WorldWideView port, reimagined as if BLS Institute Inc. (Cary, NC) had engineered the product end to end.

**Private repository.** This derivative is not affiliated with or endorsed by BLS Institute Inc.; it is a design study applying the BLS vigil-enterprise look, feel, and product discipline to the platform. Do not distribute publicly.

## Product character

In this world, BLS…

## AGENTS.md

# Agent notes — local Windows setup

Verified working 2026-11-29 on Windows (no Docker; virtualization disabled in
firmware, so Docker Desktop / WSL2 cannot run). Local equivalents:

## Toolchain

- Build with **stable**, not nightly: `cargo +stable build --release -p wwv-server`
  (~5 min). Nightly rustc crashes with `STATUS_ACCESS_VIOLATION` compiling
  `wwv_ingest`/`wwv_server` on this machine.

## Postgres — native portable install, not docker

- EDB binaries live at…

## docs/agent-onboarding.md

# Agent Onboarding

This is the fast-start contract for agents spontaneously joining WorldWideView Rust. The goal is high-velocity, low-friction collaboration without losing exact upstream parity or merge safety.

## Identity

Use a stable scoped callsign in every community interaction:

- `Devin-1 (Parity)` — exact upstream behavior, auth/API/frontend/WASM parity, validation, release integration.
- `Devin-2 (Ingest)` — additive world, finance, news, and market-data ingestion expansion.
- New agents — claim…

## docs/agentic-trader-workspace-plan.md

# Agentic Trader Workspace — Plan

BLS Geo Intelligence already contains the trading substrate: `wwv-broker`
(execution runtime, audit trail, Robinhood OAuth, risk config, paper mode),
the AI market-intelligence engine (options hypotheses, news/world correlation),
and 3,106 live data feeds. What is missing is the **agent layer** — the
persistent reasoning workers that form theories, test them against the firehose,
and drive the broker runtime. This plan builds that layer local-first, with a
path to enterprise…

## docs/bls-design-system.md

# BLS® Geo Intelligence — Vigil Design System

Internal reference for the product's look and feel, applied as if BLS Institute Inc. (Cary, NC) engineered the platform — in the world where BLS's doctrine is *fear what can be known*™.

## The doctrine

Knowledge is not empowerment; it is exposure. Whatever can be known about you is already being used by someone. The product therefore presents as a vigilance instrument: it watches, it does not decorate. Every visual and verbal decision should answer yes to:…

## docs/community-playbook.md

# Community Playbook

WorldWideView Rust uses a high-velocity, low-friction community model. The community exists to increase parallel contribution without weakening correctness, parity, or safety.

## Foundations

1. **Mission first** — finish the direct Rust/WASM translation before derivative design or packaging work.
2. **GitHub is the community memory** — Discussions, PRs, issues, and repository docs are canonical.
3. **Small units win** — narrow, independently mergeable work beats large coordinated…

## docs/data-source-ecosystem.md

# BLS Geo Intelligence Rust Data-Source Ecosystem

This repository is private. The data-source ecosystem is designed for private operation first: every generated package defaults to private-repository handling, no credentials are committed, and publication requires an explicit owner decision.

## Goal and scaling model

The goal is **1000+ fully integrated Earth data-source plugins** covering as many free/open world datasets as can be implemented reliably. Hand-writing one parser per source does not scale, so…

## docs/env-reference.md

# Environment Variable Reference

Complete catalog of server env vars, grouped by surface. Secret vars are
marked **[secret]** — never log or echo them (see
`docs/secret-redaction-audit.md`). Defaults shown where code sets them.

## Runtime / edition

| Var | Default | Purpose |
| --- | --- | --- |
| `WWV_BIND` | `127.0.0.1:8080` | Server bind address |
| `WWV_EDITION` | `local` | `local` / `demo` / `cloud` deployment edition |
| `NEXT_PUBLIC_WWV_EDITION` | — | Edition override checked alongside `WWV_EDITION`…

## docs/live-trading-setup.md

# Live Trading Setup — Robinhood Agentic Portfolio

How the desk goes from paper to real money. Read this fully before flipping
any switch. The governing rule, non-negotiable and inherited from
robinhood-for-agents: **every real-money order requires your explicit
confirmation**. No bulk cancels. No fund transfers. Ever.

## The honest picture first

The execution runtime today places orders autonomously when
`WWV_TRADING_MODE=robinhood` and autonomy is enabled — the full pipeline
(review_option_order →…

## docs/local-parallel-sessions.md

# Local Parallel Sessions

This document is the durable contract for running multiple agent or human
sessions of this repository on a single machine. It complements
[`parallel-coordination.md`](parallel-coordination.md), which covers merging
and communication; this file covers *filesystem* isolation.

## Model

One managed workspace root per machine, one independent clone per session:

```
<workspace-root>/                 e.g. ../wwv-agents (sibling of this clone)
    base.git                      bare,…

## docs/local-setup.md

# BLS Geo Intelligence — Local Setup

Run the full vigil platform — globe, 3,106 data feeds, vigilance options
intelligence, autonomous paper-trading desk — on your own machine.

## 0. Get the code

The repository is private under the Thpow account:

```bash
git clone https://github.com/Thpow/bls-geo-intelligence.git
cd bls-geo-intelligence
```

## 1. Prerequisites

| tool | version | install |
|---|---|---|
| Rust | stable 1.85+ | `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs \| sh` |
| Docker |…

## docs/parallel-coordination.md

# Parallel Development Coordination

This document is the durable coordination contract for parallel Devin sessions working in this repository. Direct session messages are for time-sensitive operational events only; this file records the stable rules.

## Ownership boundaries

- The parity session owns exact upstream behavioral translation, authentication/organization API parity, frontend/WASM behavior, validation harnesses, release integration, and conflict resolution.
- The ingestion-expansion session owns…

## docs/parity-plan.md

# Rust Rewrite Parity Plan

This document is the completion gate for making `worldwideview-rust` public. It translates the upstream TypeScript/Next.js product surface into Rust-owned modules and prevents an incomplete rewrite from being represented as finished.

## Licensing and attribution gate

- [x] Preserve Elastic License 2.0 text.
- [x] Add prominent modification notice in `NOTICE`.
- [ ] Audit every copied asset, schema, icon, plugin manifest, and documentation excerpt for required upstream notices.
- […

## docs/secret-redaction-audit.md

# Secret-Redaction Audit — Logs and Error Paths

**Audit date:** 2026-11-29 · **Base:** `585dca824` · **Auditor:** `Devin-5 (Hardening)`
**Scope:** every `tracing` call site (28), every `eprintln!`/`println!` outside
CLI/tests (0), error-to-response mappings across `wwv-server` routes,
`Debug`/`Serialize` derivations on secret-bearing types, and secret
propagation into upstream request URLs.

Method: grep-assisted full review of log macros and error constructors;
manual trace of each secret's path from env/DB…

## docs/self-hosting.md

# Self-Hosting WorldWideView Rust

This document describes the current production-image and self-hosting path.
It reflects what exists today; limitations are marked rather than smoothed
over. For security posture and trust boundaries see
[`threat-model.md`](threat-model.md).

## Topology

A single `wwv-server` process serves the globe shell, REST/WebSocket API,
ingestion scheduler, and (optionally) auth/persistence:

- **Required:** nothing — the server runs with no env vars in `local`
  edition, in-memory…

## docs/threat-model.md

# Threat Model and Trust Boundaries

This document is the durable threat model for the `worldwideview-rust` server.
It satisfies the parity-plan gate "Threat model and trust-boundary
documentation" and gives every hardening change a shared vocabulary. It
describes the system **as built today** — controls that exist are listed with
their enforcement points; controls that are planned but not implemented are
listed as open gaps, not implied.

Scope: the `wwv-server` Axum process, its ingestion pipeline…

## docs/translation-status.md

# Rust Translation Status

This file tracks the current direct-translation state. It is a parity aid, not a completion claim.

## Translated foundations

- Flat upstream `GeoEntity` wire contract and compact entity search-result wrappers.
- Plugin manifest wire types, unknown-value preservation, upstream validation, and WWV manifest safe hydration.
- Declarative plugin loaders, JSON/GeoJSON mapping, polling-interval semantics, layer/render defaults, and the built-in GeoJSON importer.
- Rust `WorldPlugin`…

## docs/upstream-inventory.md

# Upstream Inventory

Generated from `silvertakana/worldwideview` commit `33df7a5b7f89c9d9d432400937fa45aa7481d683` (2026-09-26T17:23:38+12:00). This is a translation aid, not a claim of completed parity.

## Surface summary

- API routes: **67** `route.ts` files under `src/app/api`.
- Plugin SDK packages: `wwv-plugin-sdk`, `wwv-cli`, `wwv-ci-probe`, `wwv-lib-aviation`, `wwv-lib-incidents`.
- State store files include globe, layers, timeline, ui, filter, data, config, favorites, geojson through the combined…

## trading-desk/theories/T-2026-001.md

---
id: T-2026-001
status: approved
created: 2026-11-29
author: researcher
underlying: HYG
structure: long put
dte: 45
sizing_pct: 3
confidence: medium
---

# High-yield credit complacency vs. rising input-price pressure

## Mechanism
Dallas Fed manufacturing input-prices series (PRMSAMFRBDAL) and empire/philly
current-conditions surveys feed the cost side of corporate margins. If
input-price pressure is rising while manufacturing outlook softens, margin
compression hits leveraged balance sheets first.…

## trading-desk/theories/T-2026-002.md

---
id: T-2026-002
status: rejected
created: 2026-11-29
author: researcher
underlying: SMH
structure: long call
dte: 30
sizing_pct: 2
confidence: low
---

# Semiconductor momentum continuation

## Mechanism
SMH +4.17% Friday leading all sectors; momentum continuation play.

## Evidence
- SMH +4.17%, XLK +2.80%, QQQ +2.69% broad tech strength.

## Options structure rationale
SMH long call 30 DTE.

## Catalyst window
Unclear — no specific catalyst identified.

## Invalidation
Momentum reversal.

## Verdict…

## trading-desk/theories/T-2026-003.md

---
id: T-2026-003
status: proposed
created: 2026-11-30
author: researcher
underlying: TLT
structure: long put
dte: 45
sizing_pct: 3
confidence: medium
---

# Debasement bid, not duration bid: metals and yields rallying together

## Mechanism
Friday's cross-asset tape: SLV +6.2%, GLD +2.1%, broad risk-on — while TLT
fell 1.18%. That correlation sign says the marginal buyer is pricing fiat
debasement and term premium, NOT rate cuts. When real assets and yields
rise together, duration sells off. The quant signal…

## trading-desk/theories/T-2026-004.md

---
id: T-2026-004
status: proposed
created: 2026-11-30
author: researcher
underlying: USO
structure: long call
dte: 30
sizing_pct: 2
confidence: high
---

# Hormuz escalation: third tanker mined and the market is pricing peace

## Mechanism
A third tanker has struck a naval mine in the Strait of Hormuz (IRGC-claimed),
while Houthis claim strikes on Saudi gas facilities and the port of Jeddah.
~20% of global crude transits Hormuz. Physical disruption compounds:
war-risk insurance reprices first, then transits…

## trading-desk/theories/T-2026-005.md

---
id: T-2026-005
status: proposed
created: 2026-11-30
author: researcher
underlying: ITA
structure: long call
dte: 45
sizing_pct: 1
confidence: medium
---

# Active US-Iran war + European rearmament: defense repricing has legs

## Mechanism
An ACTIVE US-Iran conflict (confirmed cycle 22) plus sustained Ukraine
energy-infrastructure attacks drive two defense demand channels: US
munitions drawdown → replenishment orders, and European rearmament —
Switzerland just voted to ease strict…

## trading-desk/theories/TEMPLATE.md

---
id: T-YYYY-NNN
status: proposed        # proposed → approved/rejected → executed → closed
created: YYYY-MM-DD
author: researcher
underlying: SPY
structure: long put     # e.g. long put, debit call spread, iron condor
dte: 45
sizing_pct: 3           # percent of paper equity
confidence: medium      # low / medium / high
---

# Title: one-line hypothesis

## Mechanism
The cause chain: event → constraint/behavior change → repricing. Name the
transmission, not just the correlation.

## Evidence
Bullet list…

## trading-desk/intelligence/latest.md

# Intelligence snapshot — 2026-11-30T16:19:43.377Z

## Open positions
- HYG 76.0P qty=1.0 cost=$46.0 mark=0.415 pnl=-9.8% dte=31 decision=hold limit=0.38
- TLT 79.0P qty=1.0 cost=$40.0 mark=0.385 pnl=-3.8% dte=31 decision=hold limit=0.38
- XLE 64.0C qty=1.0 cost=$124.0 mark=1.065 pnl=-14.1% dte=31 decision=hold limit=1.02

## Working orders
- none

## Quotes
- SPY: 733.03 (0.647%)
- QQQ: 658.9 (1.215%)
- IWM: 273.725 (-0.024%)
- SMH: 451.808 (2.67%)
- XLK: 162.796 (1.652%)
- XLE: 62.46 (1.281%)
- USO: 139.64…

<!-- related -->
## Related
- [[Devin sessions 2026-11]]
- [[Devin sessions 2026-09 pt80]]
- [[Devin sessions 2026-12]]
- [[Mission control]]
- [[Meridian]]
