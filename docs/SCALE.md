What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# Reproducible scale evidence

Run `npm run bench:scale`. It uses only local code and writes the complete measurements to [`SCALE-RESULTS.json`](../SCALE-RESULTS.json). The JSON includes the CPU model, RAM, OS, Node version, all raw trials, p50, nearest-rank p95, maximum, sampled process-memory delta, timeout and abstention outcomes. Each case runs five times in fresh child processes. A 30-second child-process deadline produces a recorded timeout abstention; a nonzero process exit or wrong result is recorded as an abstention too.

| Engine | Candidates | Completed | p50 | p95 | max | Peak RSS delta (max trial) |
|---|---:|---:|---:|---:|---:|---:|
| SQLite | 100 | 5/5 | 0.683 ms | 0.815 ms | 0.815 ms | 868,352 bytes |
| SQLite | 1,000 | 5/5 | 1.294 ms | 1.376 ms | 1.376 ms | 925,696 bytes |
| SQLite | 10,000 | 5/5 | 4.742 ms | 6.654 ms | 6.654 ms | 856,064 bytes |
| SQLite | 100,000 | 5/5 | 26.234 ms | 45.516 ms | 45.516 ms | 901,120 bytes |
| PGlite | 100 | 5/5 | 2,895.390 ms | 3,145.343 ms | 3,145.343 ms | 318,136,320 bytes |
| PGlite | 1,000 | 5/5 | 2,876.390 ms | 2,950.888 ms | 2,950.888 ms | 318,365,696 bytes |
| PGlite | 10,000 | 5/5 | 2,932.376 ms | 3,251.409 ms | 3,251.409 ms | 317,984,768 bytes |
| PGlite | 100,000 | 5/5 | 2,907.170 ms | 3,015.659 ms | 3,015.659 ms | 318,070,784 bytes |

The table above is the recorded local run in `SCALE-RESULTS.json`; rerunning the command replaces it with measurements from the current machine and load. RSS is a sampled, process-level delta (2 ms sampling plus a final sample), not a per-engine memory measurement. p95 is the largest of five observations.

## What “100,000 candidates” means

A candidate is one integer row in the range 0 through 99,999. Both engines exhaustively count all rows and evaluate the identity predicate `n = n`, then return a mismatch count. No values are sampled and no application result is cached. SQLite uses an in-memory recursive CTE. PGlite uses PostgreSQL `generate_series`. These are deliberately narrow identity workloads; they do not execute a Countertrace repair, a relational dbt model, or a warehouse query. SQLite timing is the query and in-process setup in a fresh Node child. PGlite timing includes WASM/database startup and the query. The memory measurement includes engine startup for both. A timeout, engine error, or mismatch is an abstention and stays visible in the raw JSON.

The earlier Wave 14 **18.12 ms** number measured the PGlite identity query only, after PGlite startup. It did not measure a cold run or Countertrace verification. The current cold-run measurement is **2,907.170 ms p50** on this laptop for the same narrow identity predicate plus startup. Treat the earlier number as query-only microbenchmark evidence, not end-to-end verification speed.

**What this does not show:** no warehouse-scale data, complex relational workload, production capacity, or customer workload was measured.
