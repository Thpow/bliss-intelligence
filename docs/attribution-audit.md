# Post-trade attribution audit

M3.5 reconstructs closed sas round trips from the unified order ledger and
assigns every one a theory id, initial-risk R, and a four-way attribution split:
thesis, timing, execution haircut and exit discipline.

The frozen fixture is `tests/fixtures/sas-audit-orders.json`; regenerate the
machine report with:

```bash
node tools/attribution-audit.mjs
```

Acceptance reproduction for the theory-attributed terminal sample:

| metric | value |
|---|---:|
| closed round trips | 10 |
| wins / losses | 3 / 7 |
| net P&L | -$41.84 (≈ -$43) |
| initial risk | $726.48 |
| mean R | -0.04 |

The sample excludes the legacy non-agent quant-loop TLT close and the XLE
single that was explicitly closed as a structure migration (`roll_into`); both
still receive ids in the complete 12-position reconstruction. Most historical
sas close rows are `unconfirmed`, so the audit is conservative order-intent
evidence rather than broker fill truth. The complete row-level evidence is in
`docs/attribution-audit.json`.

Attribution is deterministic and reconciles to net P&L to the cent: mark-value
edge is split across thesis/timing/exit with documented weights, while the
negative haircut component is execution shortfall plus recorded review fees.
This is an accounting decomposition for coaching, not a claim of causal proof.
