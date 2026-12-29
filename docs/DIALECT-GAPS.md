What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# Dialect gaps

The current evaluator and independent certificate checker use SQLite semantics. They do not establish compatibility with PostgreSQL, Snowflake, BigQuery or DuckDB. A construct in this list should produce `ABSTAINED` before a cross-dialect verdict is reported.

| Construct | Why semantics can differ | Current status |
|---|---|---|
| Integer division | Engines differ in result type and truncation or rounding behavior. | SQLite only; cross-engine unverified. |
| String-to-number casts | Accepted formats, whitespace, overflow and invalid-value behavior vary. | Not supported by the numeric expression grammar. |
| NULL ordering | Default ordering and explicit NULL placement differ by engine and query context. | Not modeled; abstain for relational SQL. |
| Date functions | Calendar, timezone, week-start and overflow rules vary by engine. | Not supported by the numeric expression grammar. |
| Half-way rounding | Tie handling can depend on type, function and engine. | Not modeled as a portable guarantee. |
| String-function coercion | SQLite coerces values passed to `LOWER`, `UPPER` and `LENGTH`; PostgreSQL requires compatible text arguments. | Fuzzed mixed inputs are conservatively abstained. |
| `COALESCE` type resolution | SQLite chooses the first non-NULL value dynamically; PostgreSQL resolves a common result type before execution. | Fuzzed inputs are conservatively abstained. |
| Mixed text and numeric operators | SQLite's dynamic typing may coerce text during arithmetic; PostgreSQL may reject the same expression or coerce it differently. | Fuzzed inputs are conservatively abstained. |
| Comparison result type | SQLite exposes comparison results as integers while PostgreSQL exposes booleans. | Fuzzed comparisons are conservatively abstained. |

When a target dialect is selected, the current guard uses simple expression-text patterns for division, casts, NULL ordering, date functions, `ROUND`, string functions, `COALESCE`, comparisons and mixed-type arithmetic. These are conservative abstention hints, not a dialect parser or a complete semantics checker. Unsupported grammar still rejects many constructs before execution. Do not treat an unflagged expression as verified against a non-SQLite engine.

## Engine verification record

| Engine | Verified behavior | Status |
|---|---|---|
| SQLite (Node built-in SQLite and browser sql.js) | Existing numeric expression and contract tests; existing browser worker integration tests | Executed locally |
| PostgreSQL / PGlite | None | Not installed; offline package metadata was unavailable |
| DuckDB-WASM | None | Not installed or measured |

Integer division, NULL handling, string-to-number casts, and half-way rounding have not been compared across two engines. The browser's default path remains SQLite.
