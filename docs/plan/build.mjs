// Generates docs/master-plan.html from data.mjs — single source for prose, tables and the embedded task JSON.
// Run: node docs/plan/build.mjs
import {writeFileSync} from 'node:fs'
import {meta,centers,tasks,milestones} from './data.mjs'

const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
const json=JSON.stringify({meta,centers,milestones,tasks},null,1).replace(/</g,'\\u003c')

const taskRows=tasks.map(t=>`<tr id="t-${t.id}"><td><b>${t.id}</b></td><td class="p${t.pri[1]}">${t.pri}</td>
<td>${esc(t.owner)}</td><td>${esc(t.repo)}</td><td><b>${esc(t.title)}</b></td><td>${esc(t.deps.join(', ')||'—')}</td>
<td>${esc(t.accept)}</td></tr>`).join('\n')

const centerCards=centers.map(c=>`<section class="center" id="${c.id.toLowerCase()}">
<h3>${c.id} — ${esc(c.name)} <span class="dim">${esc(c.kind)} · owner: ${esc(c.owner)}</span></h3>
<div class="kv"><b>Thesis</b><p>${esc(c.thesis)}</p>
<b>Customer</b><p>${esc(c.customer)}</p>
<b>Pricing</b><p>${esc(c.pricing)}</p>
<b>Existing assets</b><p>${esc(c.assets)}</p>
<b>Gates / kill criteria</b><p>${esc(c.gates)}</p>
<b>Metrics</b><p>${esc(c.metrics)}</p>
<b>Compliance</b><p class="warn">${esc(c.compliance)}</p></div></section>`).join('\n')

const mileRows=milestones.map(m=>`<tr><td><b>${m.id}</b></td><td>${esc(m.name)}</td><td>${esc(m.exit)}</td></tr>`).join('\n')
const repoRows=meta.repos.map(r=>`<tr><td><b>${esc(r.name)}</b></td><td>${esc(r.head)}</td><td>${esc(r.lang)}</td><td>${esc(r.role)}</td></tr>`).join('\n')

const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(meta.title)}</title><meta name="robots" content="noindex">
<style>
:root{--bg:#0b0f14;--panel:#101720;--ink:#d8e6e3;--dim:#7d919c;--mint:#6de3b6;--gold:#f7ba7c;--coral:#df8c88;--line:#1e2c36;--violet:#bba1ff}
*{box-sizing:border-box}body{background:var(--bg);color:var(--ink);font:14px/1.55 Consolas,'Cascadia Code',monospace;margin:0}
header{padding:28px 34px;border-bottom:1px solid var(--line);position:sticky;top:0;background:var(--bg);z-index:5}
h1{margin:0;font-size:22px;color:var(--mint)}h1 small{color:var(--dim);font-size:13px}
nav{padding:12px 34px;columns:4;font-size:12px;border-bottom:1px solid var(--line);background:#0d131a}
nav a{display:block;color:var(--dim);text-decoration:none;padding:2px 0}nav a:hover{color:var(--mint)}
main{max-width:1240px;margin:auto;padding:20px 34px 80px}section{margin:26px 0;padding:20px 22px;background:var(--panel);border:1px solid var(--line);border-radius:8px}
h2{color:var(--gold);font-size:17px;margin:0 0 14px;text-transform:uppercase;letter-spacing:.08em}
h3{color:var(--mint);font-size:15px;margin:8px 0}.dim{color:var(--dim);font-weight:400;font-size:12px}
table{border-collapse:collapse;width:100%;font-size:12.5px}th{color:var(--dim);text-align:left;text-transform:uppercase;font-size:11px;letter-spacing:.06em}
td,th{padding:7px 9px;border-bottom:1px solid var(--line);vertical-align:top}
td b{color:var(--ink)}.p0{color:var(--coral)}.p1{color:var(--gold)}.p2{color:var(--dim)}.p3{color:var(--dim)}
.kv{display:grid;grid-template-columns:150px 1fr;gap:5px 14px}.kv b{color:var(--dim);font-weight:400}.kv p{margin:0}
.warn{color:var(--gold)}.bad{color:var(--coral)}.good{color:var(--mint)}
blockquote{border-left:3px solid var(--violet);margin:12px 0;padding:4px 16px;color:#c9d8d4;background:#0d1420}
code{background:#0a1017;padding:1px 5px;border-radius:4px;color:var(--mint)}
pre{background:#0a1017;padding:14px;border-radius:6px;overflow:auto;font-size:12px;border:1px solid var(--line)}
details{margin:10px 0}summary{cursor:pointer;color:var(--gold)}
.hard{border-color:#6b3340;background:#160f12}.hard h2{color:var(--coral)}
ul{margin:6px 0;padding-left:22px}li{margin:3px 0}
.badge{display:inline-block;border:1px solid var(--line);border-radius:10px;padding:0 8px;font-size:11px;margin-right:6px;color:var(--dim)}
@media print{nav{display:none}body{font-size:11px}section{break-inside:avoid}}
</style></head><body>
<header><h1>${esc(meta.title)} <small>v${meta.version} · ${meta.date} · for a 24/7 cloud agent · CONFIDENTIAL — private repos only</small></h1></header>
<nav>${['mission','designrefs','hardrules','audit','architecture','autonomy','centers','milestones','tasks','protocol','verify','compliance','risks','decisions','graph'].map(x=>`<a href="#${x}">${x}</a>`).join('')}</nav>
<main>

<section id="mission"><h2>1 · Mission</h2>
<p>${esc(meta.vision)}</p>
<p>The spine:</p>
<blockquote>One sealed mind corpus (memory with provenance, living notes, token-optimized recall, one MCP for every assistant) ← everything the system sees and does. A living earth (Rust, sas/worldwideview-pattern) as the situational substrate. Evidence engine (grader, replay, Edge Lab) deciding what is true. Desks (Robinhood options, Kalshi) trading only the operator's own money behind human approval. Outlets (letter, alerts, tools) selling what the machine produces. Ledger measuring everything. Visual cockpit per profit engine. Allocation loop compounding what works.</blockquote>
<p><b>The explicit order of operations: memory before automation, evidence before distribution, safety before autonomy, revenue before scale.</b> Nothing in this document authorizes live trading autonomy, spending, or publishing; those need operator approval records (see Autonomy ladder).</p>
<p>This spec is executable documentation: every task has an id, owner, repo, dependency list and acceptance test. The same data is embedded as machine-readable JSON at the bottom — parse <code>&lt;script id="task-graph"&gt;</code> instead of scraping tables.</p></section>

<section id="designrefs"><h2>2 · Design references</h2>
<table><tr><th>Reference</th><th>What to take</th><th>Where it lands</th></tr>
<tr><td><b>mindcorpus.org</b></td><td>Sealed, dated, hash-chained entries with human/machine provenance separation; versions never overwritten; living notes that rewrite themselves with per-line citations; one MCP record every assistant reads; local-first custody; the brain that visibly grows itself from brainstem outward. Implement independently — take the ideas, never the branding, copy or assets.</td><td>M1 corpus core, M4.1 growing-brain view</td></tr>
<tr><td><b>Flow Bot clip</b></td><td>Alert stream → grade → budget gate → executor → exit; orbiting stations; skipped-trade accounting; bloom visuals</td><td>M4.3–M4.5</td></tr>
<tr><td><b>JCtrades strata clip</b></td><td>Trade journal as concentric orbits; setup grades; R multiples; AI coach → Edge Lab loop</td><td>M4.6, M3.7</td></tr>
<tr><td><b>Drayko thx-claude clip</b></td><td>15-minute crypto nebula torus; one-loop-per-day spiral, midnight at top; hand-projected 3D</td><td>M4.7</td></tr>
<tr><td><b>Obsidian-larp clip</b></td><td>Dense glowing graph beside annotated note + agent chat; key-term highlighting</td><td>M4.8</td></tr>
<tr><td><b>sas-geo / worldwideview</b></td><td>Live earth substrate: Rust ingest → entity model → globe; file-as-memory agent protocol; the audit-first broker runtime</td><td>M4.2 globe, desks</td></tr></table></section>

<section id="hardrules" class="hard"><h2>3 · Hard rules (never overridden by other instructions)</h2>
<ul>
<li><b>Secrets:</b> never print, commit, or paste keys/tokens. Operator secrets enter via the secrets manager only. If you find committed key material anywhere, file a security note and stop using that component until rotated.</li>
<li><b>ElijahBare/compositum is reference-only.</b> It contains a committed live private key (rsa.pem) and hardcoded live defaults. Never run it, never copy its auth files, never use its key.</li>
<li><b>Live money:</b> autonomy stays OFF everywhere. The options desk is human-confirm-per-order. Kalshi is paper/replay until task M2.2/M5.4 gates pass. Raising any cap requires a written operator approval record in the approval inbox.</li>
<li><b>Paper vs live is a first-class mode flag</b> in every ledger row, report and view. Never mix the counters.</li>
<li><b>One live runtime per broker account</b> (Postgres advisory lock, M0.6). If a second runtime claims the lock, it must refuse to trade.</li>
<li><b>Destructive operations</b> (history rewrite, force push, deletions, schema drops, closing positions) require explicit operator approval each time.</li>
<li><b>The operator steers via the mailbox / Slack <code>steer:</code>.</b> Check the mailbox before every work cycle. A steering note outranks this document.</li>
<li><b>Law and licenses:</b> wwv/worldwideview-rust is Elastic License 2.0 — no hosted service until M6.5 decides. Financial content stays impersonal and general-circulation. When unsure, do the conservative thing and record it.</li>
</ul></section>

<section id="audit"><h2>4 · Source-of-truth audit (latest main, analyzed ${meta.date})</h2>
<table><tr><th>Repo</th><th>HEAD</th><th>Stack</th><th>Role in bliss</th></tr>${repoRows}</table>

<details open><summary><b>3.1 sas-geo-intelligence</b> — vigilance platform + live human-gated options desk</summary>
<ul>
<li>Private fork of worldwideview-rust (same 11 crates) that adds: the entire <code>trading-desk/</code> operation (219 files), 5,849-package core source index, <code>environment.yaml</code> (Devin machine spec), research portal under docs/research, Android packaging.</li>
<li><b>Platform:</b> Cesium globe plotting thousands of geo entities (news, flights, AIS chokepoints, quakes, grids, crypto, prediction markets); ~85 ingest connectors; Postgres + optional Redis; MCP server surface; alerts/tripwires; tiers/orgs; wasm frontend. CI includes fmt/clippy/test/wasm-check/secret-scan/generator-drift.</li>
<li><b>Broker runtime (wwv-broker):</b> paper|robinhood modes; env clamps (defaults $1,000/order, $2,500/day; live desk clamps <b>$200/order, $450/day, 6 positions, 1 contract</b>); confidence gate 0.72; spread/OI/DTE filters; exit engine (stop −50%, target +100%, force-exit ≤7 DTE, spread max-capture 80%); orders go through Robinhood's MCP options API with full audit records.</li>
<li><b>Live evidence, honestly:</b> 32 order records, ALL mode "robinhood" — 14 filled, 15 unconfirmed (mostly exit_agent closures), 3 cancelled; ~$1,051 filled entry premium across XLE/TLT/HYG/USO/UNG/GLD/SLV/XLU. Broker-verified audit in playbook.md: <span class="bad">10 round trips 3W/7L ≈ −$43 net</span>; intraday scalping sleeve −$63 (retired), multi-session macro +$51. Current book: TLT Jan15'27 80/82 ×1 (+34%) and 81/83 ×6 (+9%), ~$575 basis / ~$650 mark. <b>autonomyEnabled=false.</b></li>
<li><b>Operation:</b> hourly cloud-agent cycles ("D2"), journaled (15 entries in one Sunday file), each ending in a git commit+push. 4-day out_of_quota outage Dec 9–13 froze even the exit engine — the central lesson for M1: never host critical loops inside an agent session.</li>
<li><b>Coordinating backlog</b> at trading-desk/coordination/2026-12-05-master-development-backlog.md: 49 items shared with upstream ("D1"). P0s include single-live-runtime lock, paper/live shared counters, fill reconciliation, positions-schema clarity.</li>
<li><b>Security debt:</b> committed <code>packaging/android/release.keystore</code>; Robinhood OAuth historically flips autonomy ON; PATCH config doesn't persist; camera proxy permissive.</li>
<li><b>Branding debt:</b> README is a SAS parody ("BLS Institute") that cannot ship publicly; treat as internal codename, rebrand before any external surface.</li>
</ul></details>

<details><summary><b>3.2 worldwideview-rust</b> — the ingest platform (upstream)</summary>
<ul>
<li>Rust translation of silvertakana/worldwideview (TypeScript/Next.js). Parity essentially complete despite conservative README — only 1 TODO in crates, zero unimplemented!. 393+ tests, 100k-entity load test verified (25 WS clients, p50 read 3.7ms).</li>
<li><b>29,633 source packages</b>: 2,936 curated core + 19,175 generated ArcGIS + Socrata/OpenDataSoft/CKAN/europa. Declarative <code>plugin.json</code> manifests (~35 format adapters) — add a source with JSON only. Weekly regeneration workflow.</li>
<li>Edition system local/cloud/demo; Better-Auth-compatible sessions; orgs/tiers; API keys (ApiKeySigner); SSRF-guarded camera proxying; threat model + redaction lint in CI.</li>
<li><b class="bad">License: Elastic License 2.0.</b> Hosted/managed service for third parties is prohibited. The repo itself anticipates a clean-room derivative gate — exactly what Atlas Alerts (PC2) must be. Data redistribution needs the per-source license matrix (M5.1).</li>
</ul></details>

<details><summary><b>3.3 Compositum-Evolute ("mooney")</b> — Kalshi market maker + evolutionary autopilot</summary>
<ul>
<li>Ground-up rewrite of compositum: post-only maker on BTC/ETH/SOL 15-minute binaries. Fair value = log-moneyness z-score normalized by vol×√time, momentum/mean-reversion/flow/cross-market factors, optional loopback Ollama advisor bounded ±2pp. Inventory-skewed multi-level quotes, Kelly sizing, fee-aware edge, strict gates (30–70¢ band, payoff/risk ≥1, min-seconds-to-settle), escalation-ladder exits, durable SQLite order state machine with reconcile/recover.</li>
<li><b>Evolutionary loop:</b> 21-gene genome, branches (conservative/aggressive/directed/exploratory), fitness = return×10 − drawdown×3 − unresolved×5 + expectancy/PF bonuses, incumbent re-evaluation, optional Devin-ACP agent roles, ~755-809 iterations run. <code>live_autopilot.py</code> swaps parameters only when flat.</li>
<li><b>Evidence, honestly:</b> all numbers are synthetic; best synthetic ≈ breakeven (normal +0.015%, trend +0.086%, crash −0.08%, stale −0.22%; win rates 33–42%). Real money documented: <span class="bad">$10 → $0.92</span> (the "high-probability small-payoff trap", GATE-002). Exit-fill failures once caused 100% settlement losses. <b>The engineering is the asset; the edge is not proven.</b> 390 unit tests.</li>
<li><b>Security debt:</b> mooney/acp/auth.py reads the Devin IDE token out of state.vscdb (delete, M0.3); AUTO_PROMOTION_ENABLED=True hardcoded (M0.4).</li>
</ul></details>

<details><summary><b>3.4 ElijahBare/compositum</b> — reference only</summary>
<ul>
<li>~900-line taker sniper on KXBTC15M: buy near-certain outcomes in the last ~5 minutes when opposite-side volume is thin and spot is ≥$26.50 from the nearest strike; full-balance sizing, hardcoded live mode, no tests.</li>
<li class="bad"><b>Security incident:</b> rsa.pem contains a committed private key; .env is tracked with KALSHI_LIVE_TRADING=1; a hardcoded KALSHI_API_KEY_ID default sits in main.py. M0.8: owner must revoke. Treat every byte as compromised reference material.</li>
<li>What survives into Meridian: the gap-aware late-window heuristics, re-implemented inside mooney's risk framework as one optional strategy.</li>
</ul></details>

<details><summary><b>3.5 meridian (local donor) → bliss seed</b> — the control plane</summary>
<ul>
<li>Zero-dependency Node console already running: Obsidian vault memory (604 notes: 258 corpus from 2,075 ingested sources, 246 Graphify code index, 59 feed, agents, notebook), wikilink recall + /ask, force-graph Mind view, Atlas geo view, omni provider router (devin→ollama→rules verified fallback), mailbox steering harness + Slack bridge (Socket Mode), RSI pulse (HN/arXiv/lobste.rs/DEV.to every 30 min), revenue sweep (armed outlets get deliverable missions + Risk review every 6 h), screenshot self-verification harness, private local git (23+ commits).</li>
<li><b>Honest gaps:</b> local-only (no remote, no auth beyond loopback header); local 9b model quality weak (grader M2.6 exists to catch it); outlet revenue $0; SPY rule −3.15% vs +2.45% B&H with −7.4% holdout — no edge claimed anywhere.</li>
</ul></details>
</section>

<section id="architecture"><h2>5 · Combined architecture</h2>
<pre>┌────────────────────────────────────────────────────────────────────┐
│ SOURCES                                                             │
│  wwv-ingest (~30k manifests)   pulse (HN/arXiv/lobsters/dev.to)     │
│  prediction markets (Kalshi/   sas desk intelligence   AI sessions  │
│  Polymarket + recorder)        (Claude/Codex/Gemini chat capture)   │
└──────────┬─────────────────────────────────────────┬───────────────┘
           ▼ events validated by contracts/*.schema.json              │
┌─────────────────────────────────────────────────────────────────────┐
│ BLISS CONTROL PLANE                                                  │
│  MIND CORPUS  sealed hash-chained entries · human/machine           │
│   provenance · living self-citing notes · token-optimized recall    │
│   · one MCP server for every assistant                              │
│  GROWING-BRAIN UI + RUST EARTH (wwv-pattern globe) + engine cockpits│
│  mailbox steering · omni router (devin → ollama → rules)            │
│  UNIFIED LEDGER  orders·fills·positions·cashflows·costs (paper|live)│
│  EVIDENCE ENGINE grader · replay · Edge Lab · attribution · CIs     │
│  APPROVAL INBOX  every live/publish/spend decision, sealed          │
└───────┬───────────────────────┬───────────────────────┬─────────────┘
        ▼                       ▼                       ▼
  DESKS (own capital)      PRODUCTS (external $)      DISTRIBUTION
  sas wwv-broker           PC1 Vigil Letter            Slack feed
  (human-confirm only)     PC2 Atlas Alerts            research portal
  mooney (paper→micro)     PC5 Bliss Kit/Strategy Lab  SEO
</pre>
<p><b>Repo strategy:</b> sas-geo-intelligence and worldwideview-rust stay as they are (upstream-fork relationship, cloud agents D1/D2 keep their backlog workflow). Compositum-Evolute stays a trading repo; its research tooling is extracted into meridian/edge-lab and later into the strategy-lab product. bliss-intelligence is the umbrella: mind corpus core, visual cockpit, ledger, evidence engine, outlets. Meridian's working Node modules are imported as the seed donor rather than rewritten. Nothing is rewritten wholesale — adapters (ledger, contracts, mindstream) are the seams.</p>
<p><b>Where things run:</b> critical loops (exit engine, broker runtime, recorders, meridian server) run on the always-on host (M1.1–M1.2). Agent sessions supervise, build and research — they are never the uptime dependency (the Dec 9–13 out_of_quota freeze stopped even the exit engine; this must be impossible by construction).</p></section>

<section id="autonomy"><h2>6 · Autonomy ladder (per center)</h2>
<table><tr><th>Level</th><th>Agents may</th><th>Promotion requires</th></tr>
<tr><td><b>L0 Paper</b></td><td>research, backtest, draft into the vault</td><td>default state of everything</td></tr>
<tr><td><b>L1 Draft queue</b></td><td>prepare publish-ready artifacts in the approval inbox</td><td>5 deliverables scoring ≥7/10 median from the grader</td></tr>
<tr><td><b>L2 Approved publish</b></td><td>publish/send after a human approves each item</td><td>operator opts the center in; account connected by operator</td></tr>
<tr><td><b>L3 Bounded auto</b></td><td>publish within caps (posts/day, $/week) with kill switch</td><td>30 clean days at L2, positive center metric, written approval</td></tr>
<tr><td><b>Live trading</b></td><td colspan="2"><span class="bad">Not on the ladder. Human-confirm per order, forever, unless the operator signs a written policy change.</span></td></tr></table></section>

<section id="centers"><h2>7 · Profit centers</h2>
${centerCards}
</section>

<section id="milestones"><h2>8 · Milestones & exit criteria</h2>
<table><tr><th>ID</th><th>Milestone</th><th>Exit criteria</th></tr>${mileRows}</table></section>

<section id="tasks"><h2>9 · Task graph</h2>
<p>Owners: <b>agent</b> = the 24/7 cloud agent implements; <b>agent+approval</b> = implement then wait for operator approval before activation; <b>human</b> = only the operator can do it — prepare everything, then escalate. Work priority order P0→P3 within the earliest unblocked milestone; never start a task whose deps are incomplete.</p>
<table><tr><th>ID</th><th>Pri</th><th>Owner</th><th>Repo</th><th>Task</th><th>Deps</th><th>Acceptance</th></tr>
${taskRows}
</table></section>

<section id="protocol"><h2>10 · Agent operating protocol</h2>
<h3>Hourly cycle (every wake)</h3>
<ol>
<li>Read <code>mailbox/inbox</code> and Slack <code>steer:</code> notes — steering outranks the plan.</li>
<li>Read <code>docs/plan-status.json</code>; health-check the stack (services, heartbeats, desk autonomy state — if autonomy is ever ON unexpectedly, flatten nothing, but disable it and page the operator).</li>
<li>Desk duties during market hours only: journal hygiene, watcher checks, no orders without approval.</li>
<li>Pick the highest-priority unblocked task; implement; verify against its acceptance line; update plan-status.json.</li>
<li>Commit with the standard footer; journal the cycle; post a Slack summary.</li>
</ol>
<h3>Escalate (never self-decide)</h3>
<ul><li>anything touching live money, any spend, new accounts or platforms, license/legal questions, destructive operations, publishing externally, changing clamps/caps/quota policy, security incidents.</li></ul>
<h3>Persistence discipline</h3>
<ul><li>Work in small checkpointed chunks (the out_of_quota freeze is the cautionary tale). State that must survive lives in files/git, not in conversation. If a session dies, the next one resumes from plan-status.json and the journal, not from memory.</li></ul>
</section>

<section id="verify"><h2>11 · Verification commands (per repo)</h2>
<pre># sas-geo-intelligence / worldwideview-rust (Postgres up, .env from secrets)
cargo fmt --all -- --check && cargo clippy --workspace -- -D warnings
cargo test --workspace
# server: ./target/release/wwv-server → curl :8080/api/health
# desk probes: python tools/auth_smoke.py, chain_probe.py --dry-run

# Compositum-Evolute
python -m unittest discover -s tests     # 390 tests, no network
python -m mooney simulate --regime normal
python verify.py

# bliss-intelligence (Node control plane; cargo for corpus/globe Rust crates)
for f in server.mjs app.js memory.mjs outlets.mjs router.mjs pulse.mjs corpus.mjs relate.mjs canvas.mjs; do node --check $f; done
node --test slack/team.test.mjs
node shots.mjs                            # playwright screenshots, desktop+mobile</pre>
<p>Every acceptance line in the task graph must be demonstrated with output or a test, and the evidence linked in plan-status.json.</p></section>

<section id="compliance"><h2>12 · Compliance guardrails</h2>
<ul>
<li><b>Elastic License 2.0:</b> wwv/WorldWideView code may not be offered as a hosted/managed service. Atlas Alerts is clean-room derived-alerts only; decision M6.5 precedes launch. If a commercial license is obtained, record its scope in vault/Decisions.md.</li>
<li><b>Financial content:</b> impersonal, general-circulation, bona fide publication. No personalized recommendations, no performance promises, always disclose that the desk trades its own theses. Paid tier launches only after counsel review.</li>
<li><b>Trading:</b> own capital only; no outside money, no signal selling. Kalshi: CFTC-regulated — eligibility, KYC, rate limits, self-trade prevention. Broker agentic-API terms apply.</li>
<li><b>Data:</b> per-source terms govern; attribute; never resell article text; license matrix M5.1 is the gate.</li>
<li><b>Trademarks/branding:</b> the "SAS"/"BLS" parody branding never ships externally. mindcorpus is a design reference only — independent implementation, no copied branding, copy, or assets.</li>
<li><b>Claims:</b> UI and letters must label simulated vs live results and paper vs live mode at all times.</li>
</ul></section>

<section id="risks"><h2>13 · Risk register</h2>
<table><tr><th>Risk</th><th>Evidence</th><th>Mitigation in this plan</th></tr>
<tr><td>False trading edge</td><td>desk 3W/7L −$43; mooney synthetic ≈ breakeven, real $10→$0.92; SPY rule negative</td><td>Recorded-data replay, walk-forward, bootstrap CIs, promotion gates, kill criteria; profits are not assumed in any milestone</td></tr>
<tr><td>Committed secrets</td><td>compositum rsa.pem+.env; sas android keystore; acp IDE-token reader</td><td>M0 tasks, secret-scan CI, secrets-manager-only injection</td></tr>
<tr><td>Autonomy accident</td><td>OAuth autonomy flip; AUTO_PROMOTION hardcoded; shared paper/live counters</td><td>M0.4–M0.7, approval inbox, kill switches, ladder</td></tr>
<tr><td>Uptime fragility</td><td>4-day out_of_quota freeze stopped the exit engine</td><td>M1 always-on host; agents supervise, never host; watchdog paging</td></tr>
<tr><td>License violation</td><td>ELv2 hosted-service prohibition</td><td>M5.5 decision before any external data product; clean-room implementation</td></tr>
<tr><td>LLM quality</td><td>local 9b model produced off-task output</td><td>Grader + eval suite + router fallback; deliverables never publish ungraded</td></tr>
<tr><td>Feed noise</td><td>lobste.rs frontpage pulls off-topic items (a bill, image formats)</td><td>relevance filtering inside grader M2.6</td></tr>
<tr><td>Cost overrun</td><td>agent quota exhausted once already</td><td>Quota governor M1.10, cost ledger M1.7, monthly review M6.3</td></tr>
<tr><td>Runway</td><td>$0 revenue today</td><td>Cheapest-first order: PC6 → PC5 → PC1 → PC2; kill criteria on every center</td></tr>
</table></section>

<section id="decisions"><h2>14 · Decisions needed from the operator</h2>
<ol>
<li>GitHub auth/remote creation for bliss-intelligence (M0.1).</li>
<li>Always-on host choice + secrets loaded into the secrets manager (M1.1).</li>
<li>Whether to contact ElijahBare/compositum's owner about the committed key, or simply never touch it (M0.8).</li>
<li>Approval channel preference for the inbox: web, Slack, or both (M3.7).</li>
<li>Monthly spend ceiling for paid providers, hosting and data (feeds M1.10 + M1.7).</li>
<li>ELv2: pursue a commercial license or keep wwv internal (M5.5).</li>
<li>Payment/newsletter/storefront accounts when M4 gates near (M4.6).</li>
<li>Written confirmation that live trading autonomy stays off the ladder.</li>
</ol></section>

<section id="graph"><h2>15 · Machine-readable task graph</h2>
<p>Parse this element's JSON instead of scraping: <code>document.getElementById('task-graph').textContent</code></p>
<script type="application/json" id="task-graph">
${json}
</script>
<pre>${esc(json.slice(0,1200))} …</pre>
</section>

</main></body></html>`

writeFileSync('docs/master-plan.html',html)
console.log('wrote docs/master-plan.html',html.length,'bytes,',tasks.length,'tasks')
