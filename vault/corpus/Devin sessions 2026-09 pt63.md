[[Meridian]] [[Mission control]]

# Devin sessions 2026-09 pt63

## 2026-09-11
- fef3e67a: The project is Mooney, a Kalshi crypto market-making bot. The long-term goal is to make it profitable and durable in paper trading. The…

<details><summary>fef3e67a session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot. The long-term goal is to make it profitable and durable in paper trading. The original motivation was that the bot had lost money, declining from approximately $10 to about $0.92. The user identified several causes:

- Buying YES/NO at unfavorable prices around 80–92¢ created poor risk/reward.
- Order attempts were frequently rejected by per-market exposure limits.
- Losses drained available cash.
- Exit signals were generated, but exits did not fill.
- Settlements were not being tracked.
- Signal quality was limited.

The intended end state is safer, maker-only paper trading with:

- Entry price caps.
- Reliable maker-only exit handling.
- Settlement tracking.
- Better risk controls.
- Correct minimum-order behavior.
- Controlled model weighting and genome bounds.
- Regression tests proving each behavior.
- Small, focused changes rather than broad feature development.

### Evolution of the current work

The work narrowed into regression auditing and stabilization:

1. Audited `_attempt_exits` and exit-fill behavior.
2. Added/read-reviewed stale/invalid-book exit coverage.
3. Investigated entry price caps and inclusive boundary behavior.
4. Investigated the minimum one-contract override and its equity-fraction gate.
5. Found repeated silent reverts of landed changes.
6. Performed multiple read-based ground-truth audits because test execution repeatedly failed due…

</details>
- 2b58e75e: The overarching objective is to evaluate the Mooney Kalshi crypto market-making bot using synthetic paper-trading data. The purpose is to…

<details><summary>2b58e75e session excerpt</summary>

## 1. Request and Intent

### Overall objective

The overarching objective is to evaluate the Mooney Kalshi crypto market-making bot using synthetic paper-trading data. The purpose is to determine whether apparent strategy improvements reflect genuine robustness rather than seed variance, evaluator noise, or evolutionary-selection artifacts, and to use that evidence to guide further synthetic research without treating paper results as proof of a live-trading edge.

The intended end state is an analytical report that clearly distinguishes:

- Promising synthetic evidence from validated strategy performance.
- Parameter effects from random variation and evaluator artifacts.
- Synthetic paper-trading safety indicators from real-world live-trading safety.
- Benchmark status from deployment readiness.

The intended report format is:

- `RECENT`: 2–3 sentences on the latest trajectory.
- `BIG_PICTURE`: 2–3 sentences on the overall trajectory.
- `PATTERNS`: bullets covering regime and parameter patterns.
- `ROOT_CAUSES`: bullets identifying likely underlying causes.
- `RECOMMENDATIONS`: bullets with specific, testable parameter changes.

### Current sub-task

The active question is why the five-regime mean improved between iterations 792 and 793:

- Iteration 792: approximately `-0.0244%`.
- Iteration 793: approximately `+0.3135%`.

Two parameters changed simultaneously:

- `MAX_RISK_PER_CYCLE_PCT`: `6.5` → `3.5`.
- `MODEL_WEIGHT`: `0.16` → `0.18`.

Iteration 793 was positive in…

</details>
- e2759de4: The overarching goal is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The user explicitly stated:

<details><summary>e2759de4 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The user explicitly stated:

> “GOAL: Make the strategy PROFITABLE”

The bot reportedly declined from approximately `$10` to about `$0.92`. The original motivation is to prevent continued capital loss caused by:

- Buying YES contracts at 80–92¢, creating poor risk/reward where one loss can erase many small wins.
- Repeatedly submitting orders after per-market exposure limits were reached.
- Failing to cut losses promptly.
- Generating exits that did not fill, leaving positions to settle at losses.
- Not tracking settlements, making P&L and strategy learning inaccurate.

The desired end state is a safer maker-only paper/live architecture that:

- Never buys YES contracts at 80¢ or higher.
- Never buys NO contracts at 80¢ or higher.
- Handles exits reliably while preserving maker-only behavior where required.
- Tracks settlements and win/loss accounting.
- Checks exposure before generating orders.
- Sizes positions appropriately for small accounts.
- Reduces dependence on the uncalibrated model probability.
- Includes regression tests and deterministic simulation validation.
- Demonstrates multiple positive 15-minute paper-trading windows before claiming profitability.
- Keeps live trading disabled.
- Does not create a `PROFITABLE:` commit until empirical paper results are consistently positive after realistic fees and…

</details>
- 3dff40a0: The enduring objective is to evaluate the Mooney Kalshi crypto market-making bot using synthetic paper-trading data. The purpose is to…

<details><summary>3dff40a0 session excerpt</summary>

## 1. Request and Intent

### Overall objective

The enduring objective is to evaluate the Mooney Kalshi crypto market-making bot using synthetic paper-trading data. The purpose is to determine whether apparent strategy improvements reflect genuine robustness rather than seed variance, evaluator noise, or evolutionary-selection artifacts, and to use that evidence to guide further synthetic research without treating paper results as proof of a live-trading edge.

The intended end state is an analytical report that clearly distinguishes:

- Promising synthetic evidence from validated strategy performance.
- Parameter effects from random variation and evaluator artifacts.
- Synthetic paper-trading safety indicators from real-world live-trading safety.
- Benchmark status from deployment readiness.

The desired report format is:

- `RECENT`: 2–3 sentences describing the latest trajectory.
- `BIG_PICTURE`: 2–3 sentences describing the overall trajectory.
- `PATTERNS`: bullets covering regime and parameter patterns.
- `ROOT_CAUSES`: bullets identifying likely underlying causes.
- `RECOMMENDATIONS`: bullets with specific, testable parameter changes.

### Current sub-task

The immediate analytical question is why the five-regime mean improved between iterations 792 and 793:

- Iteration 792: approximately `-0.0244%`.
- Iteration 793: approximately `+0.3135%`.

Two parameters changed simultaneously:

- `MAX_RISK_PER_CYCLE_PCT`: `6.5` → `3.5`.
- `MODEL_WEIGHT`: `0.16` → `0.18`.…

</details>
- 2ad2f63a: The overarching objective is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The motivation is the reported…

<details><summary>2ad2f63a session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The motivation is the reported collapse from approximately `$10` to about `$0.92`, attributed to poor risk/reward, repeated exposure-limit rejects, unfilled exits, and missing settlement accounting.

The user explicitly described the problems as:

- “Buying YES at 80-92 cents”
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’”
- “Cash dropped from $3.74 to $0.92”
- “Exits fire but don't fill”
- “No settlements tracked”

The intended end state is a conservative, maker-only, test-verified strategy that:

- Avoids buying expensive YES or NO contracts.
- Applies price caps and exposure controls before order submission.
- Produces exits with a realistic chance of filling.
- Tracks settlements and win/loss outcomes.
- Measures fill rates, P&L, adverse selection, settlement outcomes, and exposure rejects.
- Demonstrates consistent positive paper-trading returns across multiple windows and seeds before profitability is claimed.
- Creates a commit named `PROFITABLE: <description of what made it profitable>` only after sufficient evidence.

### Current sub-task

The current work is blocked pending operator execution. The only confirmed durable implementation artifact is:

`C:\Users\thoma\Documents\Projects\mooney\.autopilot\stabilization.patch`

The operator must inspect repository state, preserve intentional…

</details>
- c8ddc60b: The enduring objective is to evaluate the Mooney Kalshi crypto market-making bot using synthetic paper-trading data. The purpose is to…

<details><summary>c8ddc60b session excerpt</summary>

## 1. Request and Intent

### Overall objective

The enduring objective is to evaluate the Mooney Kalshi crypto market-making bot using synthetic paper-trading data. The purpose is to determine whether apparent strategy improvements reflect genuine robustness rather than seed variance, evaluator noise, or evolutionary-selection artifacts, and to use that evidence to guide further synthetic research without treating paper results as proof of a live-trading edge.

The intended end state is an analytical report that clearly distinguishes:

- Promising synthetic evidence from validated strategy performance.
- Parameter effects from random variation and evaluator artifacts.
- Synthetic paper-trading safety indicators from real-world live-trading safety.
- Benchmark status from deployment readiness.

The desired report format is:

- `RECENT`: 2–3 sentences describing the latest trajectory.
- `BIG_PICTURE`: 2–3 sentences describing the overall trajectory.
- `PATTERNS`: bullets covering regime and parameter patterns.
- `ROOT_CAUSES`: bullets identifying likely underlying causes.
- `RECOMMENDATIONS`: bullets with specific, testable parameter changes.

### Current sub-task

The immediate question is why the five-regime mean improved between iterations 792 and 793:

- Iteration 792: approximately `-0.0244%`.
- Iteration 793: approximately `+0.3135%`.

Two parameters changed simultaneously:

- `MAX_RISK_PER_CYCLE_PCT`: `6.5` → `3.5`.
- `MODEL_WEIGHT`: `0.16` → `0.18`.

Iteration 793 was…

</details>
- 16e5e399: The enduring objective is to evaluate the Mooney Kalshi crypto market-making bot using synthetic paper-trading data. The goal is to…

<details><summary>16e5e399 session excerpt</summary>

## 1. Request and Intent

### Overall objective

The enduring objective is to evaluate the Mooney Kalshi crypto market-making bot using synthetic paper-trading data. The goal is to determine whether apparent strategy improvements reflect genuine robustness rather than seed variance, evaluator noise, or evolutionary-selection artifacts, and to use that evidence to guide further synthetic research without treating paper results as proof of a live-trading edge.

The intended final analytical report should distinguish:

- Promising synthetic evidence from validated strategy performance.
- Parameter effects from random variation and evaluator artifacts.
- Synthetic paper-trading safety indicators from real-world live-trading safety.
- Benchmark status from deployment readiness.

The expected report structure is:

- `RECENT`: 2–3 sentences describing the latest trajectory.
- `BIG_PICTURE`: 2–3 sentences describing the overall trajectory.
- `PATTERNS`: bullets covering regime and parameter patterns.
- `ROOT_CAUSES`: bullets identifying likely underlying causes.
- `RECOMMENDATIONS`: bullets with specific, testable parameter changes.

### Current sub-task

The immediate analytical question is why the five-regime mean improved between iterations 792 and 793:

- Iteration 792: approximately `-0.0244%`.
- Iteration 793: approximately `+0.3135%`.

Two parameters changed simultaneously:

- `MAX_RISK_PER_CYCLE_PCT`: `6.5` → `3.5`.
- `MODEL_WEIGHT`: `0.16` → `0.18`.

Iteration 793 was…

</details>
- 85f0025a: The overall objective is to make Mooney, a Kalshi crypto market-making bot, profitable in paper trading. The user explicitly stated that…

<details><summary>85f0025a session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overall objective is to make **Mooney**, a Kalshi crypto market-making bot, profitable in paper trading. The user explicitly stated that the bot “currently LOSES money” and “has gone from $10 to ~$0.92.”

The intended end state is:

- Positive returns across multiple 15-minute paper-trading windows.
- Correct risk controls and execution behavior.
- Reliable settlement and win/loss tracking.
- Only after consistent profitability is demonstrated, create a commit named:

`PROFITABLE: <description of what made it profitable>`

No consistent profitability has been demonstrated, and no `PROFITABLE:` commit has been created.

The motivating production observations were:

1. The bot bought YES contracts at 80–92¢, resulting in poor risk/reward.
2. 109 of 141 rejected orders were rejected for “Per-market exposure limit exceeded.”
3. Cash declined from $3.74 to approximately $0.92.
4. Exit signals fired, but positions did not close before settlement.
5. Settlements and win/loss outcomes were not tracked.

### Current sub-task

The immediate task is operationally applying and verifying an already-prepared stabilization patch:

1. Check the working tree before resetting it.
2. Preserve any desired uncommitted microprice or `evolve.py` changes.
3. Reset the working tree.
4. Apply `.autopilot/stabilization.patch`.
5. Commit the stabilization changes.
6. Compile the project.
7. Run focused tests and, if possible, the full test suite.
8.…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-09 pt64]]
- [[Devin sessions 2026-09 pt62]]
- [[Devin sessions 2026-09 pt61]]
- [[Mission control]]
- [[Meridian]]
