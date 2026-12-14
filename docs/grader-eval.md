# Grader evaluation report

Generated: 2026-12-14T07:26:30.018Z
Frozen eval set: `evals/grader-briefs.json` (4893 bytes, sha256 `0b4fa645e3f75150e2f299e8f2cddd4215ceff53a178efff01a53c176bf7b5e1`)

| Provider | Cases | Median score | Mean score | Off-task | Off-task rate |
|---|---:|---:|---:|---:|---:|
| rules | 20 | 10.0 | 9.30 | 0 | 0.0% |
| ollama-local | 20 | 9.0 | 8.45 | 0 | 0.0% |

Gate: off-task rate must be below 5%. Both executed providers are at 0.0%.

`rules` ran locally against every frozen brief. `ollama-local` ran through the local-link free Ollama worker; its raw generation session was `7b5bb6f6-1b0`, and outputs are preserved in `docs/grader-eval.json`. The frozen set is intentionally fixed at 20 briefs covering signals, theories and deliverables.
