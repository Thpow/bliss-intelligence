# Self-improvement eval gate

M7.2 uses an approval-preserving loop: pulse evidence creates a proposal, a Builder branch implements the smallest change, the frozen grader eval compares before/after, and only the operator merges. Nothing in this loop auto-applies a prompt, clamp, autonomy, publish, or live-trading change.

## Required branch evidence

Before editing, capture the baseline:

```bash
node tools/grader-eval.mjs --provider=rules --report=runtime/grader-eval-baseline.json
```

After editing, capture the candidate and compare it:

```bash
node tools/grader-eval.mjs --provider=rules --report=runtime/grader-eval.json
npm run eval:delta -- --baseline=runtime/grader-eval-baseline.json --candidate=runtime/grader-eval.json
```

`tools/eval-delta.mjs` fails when median or mean score decreases, off-task rate increases, or an evaluated provider is dropped. It writes `runtime/eval-delta.json` and `runtime/eval-delta.md`; include the markdown table or summary in the improvement PR. The operator merge is the approval gate.
