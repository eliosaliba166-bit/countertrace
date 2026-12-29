What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# Governance effectiveness comparison

This is an author-reported local comparison of the existing paired fixture runs. The evidence uses the same authored model mutation and gate-control source corpus, with per-measure subcohorts where a regime can produce that outcome. Counts and Wilson 95% intervals are in [`GOVERNANCE-EFFECTIVENESS-RESULTS.json`](../GOVERNANCE-EFFECTIVENESS-RESULTS.json); interval bounds describe these finite authored cases, not a population.

| Measure | Standard fixed tests | Bounded verification, no governance | Policy-gated Countertrace |
|---|---:|---:|---:|
| False approvals | 5/25 [0.0886, 0.3913] | 5/25 [0.0886, 0.3913] | 0/25 [0, 0.1332] |
| False blocks | 0/25 [0, 0.1332] | 0/25 [0, 0.1332] | 0/25 [0, 0.1332] |
| Overfit repairs accepted | 1/1 [0.2065, 1] | 1/1 [0.2065, 1] | 0/1 [0, 0.7935] |
| Tampered evidence accepted | N/A: no certificate checker | N/A: no receipt gate | 0/1 [0, 0.7935] |
| Approval kept after approved assumption broke | N/A: no conditional approval | N/A: no conditional approval | 0/4 [0, 0.4899] |

False-block counts tie across all three regimes: none of 25 clean controls was blocked. Standard tests and bounded verification without governance also tie on false approvals: both approved the same four seed-only mutations and the one witness-only gaming repair. Both accepted that one overfit repair. The policy-gated run rejected the gaming repair and caught the four seed-only mutations. N/A means the regime does not implement that evidence path, not that it passed.

The measured cases include 24 authored mutations of five local jaffle_shop models, 24 exact-restoration controls and one clean gate repair, a witness-only gaming repair, one tampered certificate, and four authored assumption-break cases. The three regimes share the 25 bad cases and 25 clean controls. Tampering and assumption-break checks are separate mechanisms, so the first two regimes have N/A in those cells. The full result names denominators and provenance. There is no adoption claim.

Run `node governance-ablation-wave14.mjs` to regenerate the paired source results and `node --test governance-ablation-test.mjs` to check them. The comparison result is checked by `node --test governance-effectiveness-test.mjs`.
