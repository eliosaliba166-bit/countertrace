What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# Benchmark results

Generated from REAL-BUG-CORPUS/RESULTS.json (2026-12-27T12:54:00.547Z) and DBT-PROBE-STRESS.json.

## Frozen real-bug corpus

Coverage: 20 reviewed, 7 runnable, 8 not runnable, 5 excluded.

| Policy | B=2 | B=4 | B=8 |
|---|---:|---:|---:|
| Countertrace deterministic path | 7/7 (64.57%–100.00%) | 7/7 (64.57%–100.00%) | 7/7 (64.57%–100.00%) |
| Random probing (100 seeds) | 7/7 (64.57%–100.00%) | 7/7 (64.57%–100.00%) | 7/7 (64.57%–100.00%) |
| Boundary-value probing | 7/7 (64.57%–100.00%) | 7/7 (64.57%–100.00%) | 7/7 (64.57%–100.00%) |
| Constant-seeding | 7/7 (64.57%–100.00%) | 7/7 (64.57%–100.00%) | 7/7 (64.57%–100.00%) |
| NoREC/TLP-style oracle | 4/7 (25.05%–84.18%) | 5/7 (35.89%–91.78%) | 5/7 (35.89%–91.78%) |

Random successful seed runs: 536/700 at B=2, 680/700 at B=4, 700/700 at B=8. Countertrace ties boundary-value probing and constant-seeding at all three budgets (7/7 each); the real-bug comparison has no case-level Countertrace loss.

This is a small frozen set of seven runnable cases from a shared-author extraction. It does not establish generalization, production benefit, or relative performance against the projects in COMPARISON.md.

## Synthetic stress comparison

Synthetic DAG stress test with missing observations, variable test costs and an unknown-cause state. Conditional independent failures use the declared likelihood. Expected bits use the full generating posterior. Cost-aware selectors receive identical declared costs. Unknown causes count as top-one misses. No real incident outcomes.

| Regime | Cases | Learned top-1 | Heuristic top-1 | Learned bits/cost | Heuristic bits/cost | Oracle bits/cost |
|---|---:|---:|---:|---:|---:|---:|
| Branching | 300 | 171/300 | 136/300 | 0.125 | 0.104 | 0.225 |
| Long chains | 300 | 89/300 | 81/300 | 0.109 | 0.100 | 0.154 |
| Sparse and noisy | 300 | 38/300 | 36/300 | 0.019 | 0.019 | 0.029 |

This synthetic DAG study concerns test selection for incident diagnosis, not SQL transform verification. It is reported separately and must not be combined with the real-bug corpus as if they were one benchmark.

## Cost and control coverage

The frozen real-bug runner records case-level detection totals, but it did not retain per-case query counts, elapsed time, witness size or shrinking results. The old wrapper emits only a boolean divergence, so its abstention state is also unavailable. The table keeps those fields explicit rather than inferring them from budget values.

| Method | Solved / unsolved / abstained at B=8 | Probes to first witness | Wall clock | Witness minimality | Clean controls / false passes |
|---|---:|---|---|---|---|
| Countertrace deterministic path | 7 / 0 / not represented | Not recorded | Not recorded | Not measured; relational shrinker absent | Five authored numeric controls, 0/15 false passes across B=2, 4, 8 |
| Random probing (100 seeds) | 7 / 0 / not represented | Seed-level totals only: 700/700 hit; per-witness counts not recorded | Not recorded | Not measured | None in frozen corpus; false passes not measured |
| Boundary-value probing | 7 / 0 / not represented | Not recorded | Not recorded | Not measured | None in frozen corpus; false passes not measured |
| Constant-seeding | 7 / 0 / not represented | Not recorded | Not recorded | Not measured | None in frozen corpus; false passes not measured |
| NoREC/TLP-style SQLite wrapper | 5 / 2 / not represented | Not recorded | Not recorded | Not measured | None in frozen corpus; false passes not measured |

No negative controls were included in the frozen real-bug corpus. These omissions prevent a cost-normalized comparison between the five methods; the observed detection tie remains the only measured comparative outcome. The separate five authored clean controls (0/15 false passes for the Countertrace path over B=2, 4, 8) are not a substitute for independent real-bug negative controls.
# Wave 5 mutation check (2026-12-27)

For `floor(a*(10000-d)/10000)` over integer inputs 0–10000, the deterministic
mutant list was frozen before probing. At budget 8, 2 of 3 mutants were killed.
The Wilson 95% interval is 20.77%–93.85%. The surviving mutant injects a
boundary branch at `a=0`; the current probe set did not hit it. Mutant-list
SHA-256: `1146f0b20b89d7f3f9e036fc80d2279173c3495c60ef1d3036f2831a70ad8090`.
This is one contract and three hand-built mutants, not a general detection rate.
