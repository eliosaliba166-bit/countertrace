What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# Measured repair benchmark

The measured set contains three authored synthetic numeric faults. The agent gate received the deterministic proposal shown by each fixture. The smallest-fix suggester ran its fixed rules and checked candidate repairs against SQLite, SQLite WASM and hold-out probes.

| Fixture | Gate result | Repairs found | Hold-out | Overfit rejected | Probes | Rounds | Suggester |
|---|---|---:|---|---:|---:|---:|---|
| Constant offset | `VERIFIED_WITHIN_BOUNDS` | 1 | Pass | 0 | 66 | 2 | 1 passing suggestion |
| Witness-only branch | `REPAIR_OVERFITS` | 0 | Rejected | 1 | 47 | 1 | 1 passing suggestion |
| Unchanged faulty expression | `REPAIR_OVERFITS` | 0 | Rejected | 1 | 47 | 1 | 1 passing suggestion |

Totals: **1 of 3 repairs found**, **1 passed hold-out**, **2 rejected**, **160 probes** (25 in the gate and 135 in the smallest-fix suggester), and **4 gate rounds**. Failures are retained in the result file. The unchanged faulty proposal is classified by the hold-out layer as overfit because it fails the known witness; this is an observed label from the existing verifier. The suggester's passing candidate is a separate suggestion and does not change the gate verdict.

Wave 12's dbt-lite inventory contained 58 integration-fixture queries but zero authored model mutations and no model-level fixture contracts. It contributes zero repair cases; no outcomes are inferred for those queries.

Replay with `node repair-benchmark.mjs`. Tests: `node --test repair-holdout-test.mjs smallest-fix-suggester-test.mjs repair-benchmark-test.mjs`. The full rows, per-case probe and round counts, suggester misses, and failure list are in [`REPAIR-BENCHMARK-RESULTS.json`](../REPAIR-BENCHMARK-RESULTS.json).
