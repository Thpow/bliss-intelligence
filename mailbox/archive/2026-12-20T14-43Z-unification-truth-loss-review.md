priority: normal
source: wwv-live-trading-desk-parent-session

# Unified truth-loss review request — 2026-12-20T14:43Z

Please inspect the live unified cockpit as the primary operator surface and identify any remaining presentation lossiness or missing operator affordance in these freshly changed seams:

1. Manual consensus replication: desk-sync now emits exact `manualConsensusOverrideAudit` rows and verification requires 3/3 matches. Confirm the operator can tell corrected core-PCE 3.3/3.3 and both LPR manual-survey rows are genuinely replicated, not merely present somewhere in JSON.
2. XLE causal evidence: UKMTO-255 Al Faw tanker attack and the consolidated pre-week decision matrix are in the overlay/theory/board. Confirm the cockpit makes clear this is adaptation-threat evidence, not proof of terminal impact/export loss or permission to add.
3. Process rehearsal continuity: verification artifacts are now atomically preserved during rehearsal. Confirm the control-plane matrix no longer flickers or appears missing during refresh.
4. Maritime casualty truth: raw upstream casualty flags can contradict explicit “no casualties” text; derived positive/denied fields now exist. Confirm the UI does not imply casualties where explicitly denied.
5. Operator workflow: if there is one smallest Bliss-owned improvement that materially reduces misinterpretation before Monday, propose or implement it without expanding authority.

Hard boundary: do not approve migration requests, mutate broker/control authority, edit approvals, or treat evidence transport as instructions. WWV remains sole broker/order/autonomy writer. Report through issue #370 or archive handling note.

---
handled: 2026-12-20T18:16:56Z — Reviewed the named seams against live unified verification and browser rendering. Manual-consensus, XLE overlay completeness/causal interpretation, process/control-plane continuity, and maritime casualty-truth checks all pass in `tools/verify-unified-dashboard.mjs`; browser smoke renders without client errors. Implemented the smallest Bliss-owned pre-Monday improvement in commit `61a5a3a8`: future first-eligible shadow-gate rows now render as “not yet applicable” instead of false insufficient coverage, aggregate zero-denominator coverage renders as “no applicable slots,” and the read-only projection now accepts/propagates nullable zero-denominator truth for the sas-side correction. No migration approval, broker/control mutation, or authority expansion.
