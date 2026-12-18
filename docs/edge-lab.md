# Edge Lab harness

`edge-lab/` is the first clean-room implementation of the M3.3 strategy harness. It gives the adapters the same evaluation contract so research cannot become a one-off script with incomparable metrics.

## Contract

A strategy adapter exposes:

- `id`: stable adapter identifier
- `genome`: explicit tunable parameters; no hidden proprietary defaults
- `hypothesis`: the falsifiable edge being tested
- `decisions(rows, {tradesFrom})`: deterministic chronological admission decisions. Each decision carries the integer input-row `index` it was made at; rows before `tradesFrom` are warm-up only and produce no new decisions. Admission decisions are outcome-independent: a missing realized outcome may omit settlement, but must not erase or rewrite the admission decision
- `evaluate(rows, {tradesFrom})`: deterministic evaluation of those decisions returning `trades`, `netPnl`, `expectancy`, `winRate`, `profitFactor`, and `maxDrawdown`. `profitFactor` is `null` when there are no losses; every other numeric metric must be finite

Rows are chronological. Stateless adapters must ignore rows before `tradesFrom` when producing out-of-sample metrics. `tradesFrom` marks the first out-of-sample decision index when the harness passes warm-up rows followed by out-of-sample rows. An adapter may use earlier rows as warm-up state, but a decision at index `i` must use only rows `0..i`; later rows may be used only as realized outcomes when accounting for that decision. Shuffling is forbidden.

The harness fail-closed audits this separation before writing a verdict. Candidate train and combined warm-up/OOS evaluations, incumbent evaluation, and every stress scenario call `decisions` under truncation and deterministic future-row-mutation probes. If decisions at or before the probed row change, are non-chronological, are emitted before `tradesFrom`, or carry invalid row indexes, the run throws and appends no verdict entries. Evaluation rows and arrays are deep-frozen clones, so adapter attempts to mutate replay input fail instead of contaminating later train/OOS, incumbent, stress, or audit evaluations. Result payloads carry `causalAudit` decision/probe counts.

JavaScript cannot create a hard temporal boundary while `evaluate` receives the complete warm-up/OOS array: freezing prevents writes, not reads, and the runtime cannot prove whether an arbitrary `evaluate` internally consumes only its declared causal decisions. The enforceable contract is therefore behavioral plus structural: `decisions` must survive the probes, `evaluate` must be implemented through that same causal path, and regression tests must mutate future rows. The three default adapters follow that path; truly adversarial adapter code can still lie unless it is externally reviewed or sandboxed.

## Adapters

- `kalshi-maker`: binary-contract rows with `at`, `yesPrice`/`price`, `bestNoBidCents` for NO-side admission, `fairProbability`/`modelProbability`, and `settledYes`/`outcome`. The current candidate is deliberately NO-side-only by default because realized diagnostics show YES-side model probabilities are systematically overestimated; `entrySides: "both"` remains measurable for controlled comparison. Because that side selection was diagnostic-motivated on the initial recorder sample, current replay is formation evidence rather than pristine prospective validation; the evidence gate must accumulate forward data before acceptance. The candidate never fabricates a NO complement when `bestNoBidCents` is absent, limits overlapping exposure to one open position per market by default, and is compared against the former yes-only incumbent under the same inventory cap. When recorder rows carry public-tape fill evidence, evaluation counts only strict trade-through eligibility as a model fill; exact touches are `touched-only` and skipped because queue position is unknown. Even strict trade-through rows are eligibility evidence, not a queue-fill guarantee. The submission-latency stress additionally discards strict-through evidence first observed less than five seconds after the decision; because only first-through evidence is retained, this can discard rows that might fill later and is intentionally conservative.
- `options-spread`: rows with `at`, `expectedMovePct`, `atmIvPct`/`ivPct`, `spreadPct`, and realized `returnPct`; directional sas exports must carry an explicit `direction` of `long` or `short`; `flat`/missing directions are not admission candidates. When `directionalReturnPct` is present, evaluation uses the direction-signed realized move rather than treating every candidate as long. Sas exports may additionally carry `dataQuality` severity/flags and `qualityPolicy: report-only-not-filtered`, which the Engines cockpit summarizes without treating as a filtering decision
- `vertical-spreads`: fixed-strike reconstructed vertical rows with `at`, explicit `direction`, entry-known `signedMomentumPct`, `rewardRiskRatio`, `entryCostPctOfWidth`, realized `returnPct`, and optional `conservativeFrictionPctOfDebit`. The base measurement already uses conservative entry/exit reconstruction; stress double-cost subtracts the embedded friction one additional time rather than pretending spread cost is zero. Its evidence gate is deliberately stricter than the default: positive validation also requires a UTC-day expectancy t-stat of at least 2 so same-time cross-sectional rows cannot masquerade as independent evidence
- `spy-rules`: rows with `at` and `close`, evaluated with explicit momentum lookback and transaction cost

For `kalshi-maker` and `options-spread`, the outcome field on the decision row is settlement evidence only. For `spy-rules`, closes through row `i` are decision inputs; row `i+1` is used only as the realized outcome for a row-`i` decision. Metrics carry explicit native units in verdict text: `kalshi-maker` is fixed-size USD-model P&L, while `options-spread` and `spy-rules` are fractional returns net of modeled cost; never compare raw net values across adapters as if they share units.

These adapters are harness-compliant research scaffolds, not evidence of a live trading edge. Synthetic rows establish software behavior only.

## Evidence data integrity

`GET /engines` exposes a machine-readable `integrity` object for each Edge Lab dataset, and the cockpit evidence cards render the same facts. Continuous scans also refresh `dataQuality` plus `dataQualityAt` per dataset in `runtime/edge-runner.json` even when an unchanged input hash does not need a new verdict. The integrity payload is versioned as `edge-data-quality-v1` and reports row-object counts, valid/invalid timestamps, duplicate timestamp rows, input-order reversals, observed positive interval count, and median/largest gaps in seconds. It also reports adapter-schema coverage: rows carrying the fields needed for a decision and rows carrying a realized outcome (`settledYes`/`outcome`, `returnPct`, or the next positive SPY close).

Runner state retains a bounded `qualityHistory` of at most 96 input/quality transitions plus `dataQualityTrend`, whose `deltaFromPrevious` reports exact row-count, anomaly-count, gap, and coverage differences from the previous retained transition. The history is transition-only, not an evenly spaced time series: unchanged scans refresh `dataQualityAt`/`observedThroughAt` without appending duplicate entries. If verdict evaluation itself fails, the runner records `observedHash`, `lastError`, quality, and history but deliberately does not mark that input hash/harness version verdict-complete, so the next scan retries. Any earlier completed run is kept only under namespaced `lastCompletedRun` metadata rather than mixed with the current failed observation. These deltas make integrity regressions and recoveries reviewable over time without deriving a cadence verdict or filtering rows as edge policy. `dataQualityTrend.explanation` restates the same transition as exact factual before/after values (for example decision-input coverage falling from 100.0% to 85.7%), and the cockpit uses that explanation so operators can identify which integrity fact changed without interpreting it as a pass/fail cadence.

Harness verdicts also carry an explicit evidence gate. Built-in adapters currently require at least 30 realized out-of-sample trades across at least 10 distinct UTC days **with realized trades** before a positive result can be called `research-accepted`; otherwise a positive small sample is `insufficient-evidence`. When an adapter exposes trade-day diagnostics, those diagnostics supersede raw input-row days so continuous data collection cannot satisfy the day count while trades remain clustered in a few sessions. The Kalshi candidate additionally requires UTC-day expectancy t-stat at least 2, treating each day's mean per-trade outcome as the observation unit; this is deliberately stricter than raw per-trade significance because same-day crypto positions are correlated. Kalshi evidence also starts only at the declared prospective-freeze timestamp (`2026-12-18T14:30:00Z` by default); earlier rows are warm-up/formation evidence because the NO-side hypothesis and measurement methodology were diagnostic-motivated on that sample. Formation rows remain visible as explicitly labeled `formationOutOfSampleMetrics` research-lead diagnostics but cannot count as pristine prospective validation; stress scenarios likewise emit trades only after the freeze while using earlier rows solely as causal warm-up. A candidate can still be `rejected` before those minimums when it fails the incumbent, stress, cost, or positive-performance gates; the evidence minimum exists to prevent weak positive validation, not to hide affirmative negative evidence. This gate does not promote an adapter or authorize capital. It only prevents tiny or statistically fragile positive samples from masquerading as validated evidence. Custom adapters inherit the conservative trade/day default unless they explicitly declare different thresholds; any override is visible in the result payload rather than hidden.

Harness results also carry versioned `edge-outcome-maturity-v1` evidence derived from the causal decision audit and realized-outcome trade metrics. It reports causal admission decisions, realized trades, unmatured decisions, realized coverage, realized expectancy/sign when realized trades exist, and a factual maturity diagnostic (`no-admission-decisions`, `no-matured-outcomes`, `partially-matured`, `matured`, or `inconsistent-trade-decision-count`). The continuous runner persists the same object per dataset, backfills it for unchanged legacy runs from the idempotent run manifest without resealing duplicate verdicts, and `/engines` renders a compact maturity line. This distinguishes missing admission evidence, decisions whose outcomes have not matured, and matured outcomes with negative/positive expectancy without changing verdict gates or filtering rows as edge policy.

These are visibility facts, not automatic capture acceptance. Expected cadence is source-specific and Kalshi rows can legitimately share timestamps across contracts, so duplicate rows and gaps are exposed for review rather than hidden behind a synthetic pass/fail badge. Low realized-outcome coverage can also be truthful while markets remain unsettled. Producer-specific export quality (for example sas chain `dataQuality` severity/flags) remains separate under dataset `quality` and is report-only evidence, not an implicit filtering policy.

## Running

```bash
node edge-lab/run.mjs \
  --kalshi-maker kalshi-rows.json \
  --options-spread option-rows.json \
  --vertical-spreads vertical-rows.json \
  --spy-rules spy-rows.json
```

Every run:

1. splits rows chronologically without overlap;
2. audits causal admission decisions, then evaluates train and out-of-sample segments through the same adapter interface;
3. appends one sealed corpus entry per adapter;
4. writes a generated living note in `vault/Edge lab <run>.md` with hypothesis, aggregate data window, explicit train and final-OOS-holdout windows, OOS result, and `[entry:<sha256>]` citations.

The harness fails closed when a dataset is missing or an adapter returns malformed/non-finite metrics. Corpus verdict entries are appended as one batch only after every adapter evaluation passes validation, so a later bad adapter cannot leave a partial verdict. M3.3 remains dependent on the M3.2 market-data foundation before its final acceptance can be claimed.

## Run manifest and idempotence

Each corpus directory also carries `edge-lab-manifest.json`, an operational outbox keyed by `runId + inputFingerprint`. The fingerprint covers the harness version, train fraction, stress scenarios, adapter parameters/hypotheses, adapter evaluation and decision implementation source, incumbents, and timestamp-canonicalized input rows when timestamps are unique; it intentionally excludes the execution timestamp. Records move through `pending`, `entries-appended`, and `completed` with entry ids and the deterministic result payload.

An exact rerun reuses the prior sealed entries instead of appending semantic duplicates. Verdict entries carry `edge-lab-input:<sha256>` and the generated note is scoped to that fingerprint, so changing input rows or genome parameters under the same `runId` replaces the note scope rather than mixing old and new evidence. Generated rendering suppresses exact duplicate verdict lines that may already exist in the sealed corpus. If a run crashes after entries are appended but before the note is completed, rerunning the same command recovers the missing living note from the outbox, or from matching sealed entries if the crash happened before the outbox update itself, without adding new entries.

## Weekly coach loop

`coach.mjs` implements the M3.7 first increment. It mines closed journal round trips by `underlying + strategy`, chooses the worst sufficiently evidenced negative-expectancy setup first (otherwise the strongest setup for validation), and creates a deterministic weekly `coach_<hash>` proposal. The proposal always tightens or conservatively validates entries; it is never auto-applied.

When `runtime/edge-lab/<adapter>.json` exists, the server tests the proposal through the normal Edge Lab harness and writes the usual sealed/cited verdict note. Missing adapter data returns `missing-dataset`; rows must also carry the proposal's `underlying` and `strategy` (or exact `setup`), otherwise the run returns `missing-setup-dataset`. Both states write no verdict rather than fabricating evidence or mixing unrelated trades. `GET /coach` reports the weekly state, `POST /coach/run` forces a manual run, and the Strata coach panel displays the tested experiment alongside the retrospective coach review.


### Kalshi fee truth

The live Kalshi candidate uses the public series fee schedule in the base case: `KXBTC15M` is plain `quadratic`, so resting maker fills currently pay no exchange trading fee. The harness still measures a `maker-fee` stress at the standard quadratic maker coefficient `0.0175`, rounded up per execution to whole cents. A positive base result alone is therefore not enough; the maker-fee stress is the conservative economics check.
