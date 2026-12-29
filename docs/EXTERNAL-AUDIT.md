What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# External project audit

## Frozen selection

`EXTERNAL-AUDIT/FREEZE.json` was written before execution and records the selection rule and integrity hash. The audit reviewed 400 available `dbt-utils` history commits and selected 10 eligible changes to supported expression or relational behavior. The `jaffle-shop` checkout had one imported snapshot commit and no eligible change history, so it contributed zero selections; no change was silently counted as an audit case.

## Results

`EXTERNAL-AUDIT/RESULTS.json` contains all 10 reconstructed cases and their outcomes:

- 9 `COUNTEREXAMPLE_FOUND`
- 1 `NO_DIFFERENCE_OBSERVED` in the supported SQLite reconstruction
- 0 abstentions
- 0 unsupported constructs
- 9 historical changes refound

Each case uses a minimal authored SQL reconstruction and finite fixture. The original dbt project models are not executed, and these results do not establish a production detection rate. The single no-difference result means only that this fixture and query pair showed no difference in the supported wrapper.

## Reproduction and source limits

Run `node EXTERNAL-AUDIT/run.mjs` to execute the frozen cases with Node’s built-in SQLite. Run `node --test EXTERNAL-AUDIT/external-audit-test.mjs` to check the freeze, recorded outcomes, source IDs, and bounded status counts.

The source clones and commit diffs were supplied under `external-sources/`; the current submission export does not include those cloned repositories. Commit IDs and the overall freeze hash are recorded in the freeze and result files so the reconstruction set can be reviewed without treating local fixtures as original production models.

## dbt-lite inventory (Wave 12, frozen before rendering)

[`DBT-LITE-FREEZE.json`](../EXTERNAL-AUDIT/DBT-LITE-FREEZE.json) records SHA-256 hashes for every selected SQL file before the run. The local `external-sources/jaffle-shop` checkout had **0 SQL models** (only Git metadata); `dbt-utils` had **58 SQL files under integration_tests/models**. Those 58 files are fixture queries, not production models. Of them, 13 rendered through the limited `ref`/`source`/`config`/comment subset and 45 abstained with an `unsupported Jinja: <construct>` reason. All 58 records are present in [`RESULTS-V2.json`](../EXTERNAL-AUDIT/RESULTS-V2.json); all 58 abstained overall because no authored model-level fixture contracts were available. Therefore **0 authored mutations were run or caught**, and equal-budget boundary, constant-seeding, and random comparisons are not estimable. This does not replace the historical 10-case reconstruction above; it adds a measured inventory while preserving the absence of eligible model contracts. Run `node EXTERNAL-AUDIT/dbt-lite.mjs --write` and `node --test EXTERNAL-AUDIT/dbt-lite-test.mjs` to reproduce the renderer and result audit.

## Wave 14 real jaffle models (R1)

[`RESULTS-V3.json`](../EXTERNAL-AUDIT/RESULTS-V3.json) records the no-network run of the five real `jaffle_shop` models: three staging models plus `orders` and `customers`. All five rendered through the dbt-lite `ref`/`config` path, built in dependency order on the 100-row customer, 99-row order and 113-row payment seeds, and built again in PGlite. SQLite and PGlite output rows and SHA-256 checksums match for all five seed outputs.

The contracts were frozen before mutation execution in [`JAFFLE-CONTRACTS.json`](../EXTERNAL-AUDIT/JAFFLE-CONTRACTS.json), SHA-256 `c7ca6fdab451a434c77f77c76e67064f1c2aec0c1bbd2560fd56be83d8076144`. They cover decimal cents conversion, order payment sums, customer lifetime value, distinct order counts and join grain. Seed fixtures pass all five checks. On generated cents `[1777, 2555, 2555, 1001]`, the source model's `amount / 100` truncates in both tested engines and fails the decimal contract on all four rows (for example `1777 -> 17`, expected `17.77`). This is a known integer-division semantic gap against the authored decimal contract; the seed data masks it because all source amounts are whole-dollar cents. The two engines otherwise matched the five seed model outputs.

The authored mutation set contains 24 labelled mutations and ran each against both seed and generated-domain fixtures. Countertrace found 24/24 with no abstentions, using two fixture probes per mutation: 20 first witnesses arrived on the seed, four required the generated fixture, and the remaining first-witness counts are recorded per mutation. Equal-budget baselines ran two distinct, hashed fixtures per mutation: boundary value caught 23/24 (missed M15), constant seeding caught 23/24 (missed M15), and seeded random caught 22/24 (missed M12 and M15). These are fixture outcomes, not a general superiority claim; Countertrace ties the baselines on most cases, and the baseline losses are stated explicitly.

The read-only support-gap scan covers four `mrr-playbook` model files and one `attribution-playbook` model file: six `OVER` window-function occurrences, zero lateral joins, and seven dialect-specific function or macro invocations. The analysis SQL in attribution-playbook is excluded from the requested model count. The scan reads these unlicensed sources for construct counts only and copies none of their SQL.

Reproduce and test with `node EXTERNAL-AUDIT/real-jaffle.mjs` and `node --test EXTERNAL-AUDIT/real-jaffle-test.mjs`. Source model code remains unchanged. Mutations are authored evaluation cases, not upstream defects; no adoption or production claim is made.
