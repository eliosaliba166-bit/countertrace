What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# Cross-engine expression fuzz

This seeded run compares generated expression results in Node's SQLite engine and local PostgreSQL via PGlite. It is evidence about Countertrace's conservative dialect guard on authored expressions. It is not a database bug corpus or a claim of broad dialect compatibility.

| Measurement | Result |
|---|---:|
| Generator seed | `130013` |
| Generator SHA-256 | `3ead7ef79f032412676b968be68e263810f1875341d8c3222a0ecbcc4b188d60` |
| Generated expressions | 2,000 |
| Fixed probe grid | 8 × 8 = 64 pairs per expression |
| Matching cases | 326 |
| Divergent cases | 1,674 |
| Known dialect gaps flagged `ABSTAINED` | 1,674 |
| Explained new gaps | 0 |
| Unexplained divergences | 0 |
| Divergences silently passed by the guard | 0 |

The grammar covers integer and decimal arithmetic, division, rounding, `CASE`, `COALESCE`, comparisons, `LOWER`, `UPPER`, `LENGTH`, and NULL operands. PostgreSQL numeric driver text is normalized to numeric values when the generated expression has no string literal, so transport encoding alone is not counted as a SQL divergence. Each divergent category has runnable SQL in the result JSON; prepend the documented 64-row `probes(x,y)` grid to reproduce a row-wise case.

Two newly measured causes were added to [`DIALECT-GAPS.md`](DIALECT-GAPS.md): SQLite dynamic coercion in mixed text/numeric arithmetic, and differing `COALESCE` type resolution. String-function coercion and comparison result typing are also listed. The guard uses conservative text patterns and may abstain on valid portable SQL. The result does not prove the guard is complete outside this generated grammar.

Replay with `node cross-engine-fuzz.mjs`. The deterministic check is `node --test cross-engine-fuzz-test.mjs browser/cross-engine-test.mjs`. Machine-readable counts and examples are in [`CROSS-ENGINE-FUZZ-RESULTS.json`](../CROSS-ENGINE-FUZZ-RESULTS.json).
