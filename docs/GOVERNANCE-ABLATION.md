What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# Governance ablation

## Wave 14 paired fixture results

[`GOVERNANCE-ABLATION-RESULTS.json`](../GOVERNANCE-ABLATION-RESULTS.json) uses the 24 authored R1 jaffle mutations, one witness-only gaming repair rejected by the existing gate, one clean repair accepted by that gate, and 24 exact restorations of the unmutated jaffle outputs. Four R1 mutations (`M01`, `M11`, `M12`, `M15`) pass the seed fixture and fail generated-domain probes. Each safeguard is compared on a paired finite fixture set. The reported intervals are Wilson 95% intervals and describe these cases only.

| Safeguard | False approvals without → with | False blocks without → with | Observed result |
|---|---:|---:|---|
| Hold-out check | 5/25 → 0/25 | 0/25 → 0/25 | Rejected the four seed-only mutations and the gate-produced witness-only gaming repair. |
| Change-intent contract | 5/25 → 4/25 | 0/25 → 0/25 | Blocked the gaming repair outside its declared region. It did not catch four semantic faults that stayed inside their declared model regions. |
| Risk-map-guided probes | 5/25 → 0/25 | 0/25 → 0/25 | Generated probes reached the four seed-only cases and exposed the witness-only repair. |
| Conditional revocation | 4/4 → 0/4 | 0/25 → 0/25 | Rechecked assumptions after generated data arrived and revoked each affected seed-only approval. |

There was no observed false-block effect for any safeguard. That is a zero count in 25 repair controls, not proof that false blocks cannot occur. Change intent reduced one gaming false approval but left the four seed-only semantic faults; the evidence supports treating it as a scope guard, not a correctness check. Hold-out and risk-guided probing tied at zero false approvals in this fixture set. No safeguard is claimed to generalize beyond these authored cases.

Run `node governance-ablation-wave14.mjs` and `node --test governance-ablation-test.mjs` to reproduce and validate the result. Earlier Wave 12 `n=0` claims are superseded by this finite paired dataset, while their warning against inventing population effects still applies.
