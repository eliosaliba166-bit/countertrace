# Scope comparison

This is a feature boundary summary, not a head-to-head benchmark. Notes below
come only from each project's README. Gulliver's README could not be verified
in the available sources, so that row is explicitly marked unverified.

| Project | README source | Countertrace's current scope relative to it |
|---|---|---|
| VeriEQL | [Paper](https://arxiv.org/abs/2403.03193) | Bounded query-equivalence verification with integrity constraints and counterexample databases. Its paper evaluates whether reported counterexamples are genuine and documents limits from bounds, unsupported syntax and timeouts. Countertrace is much narrower and probes numeric expressions. |
| Cosette | [Paper](https://www.cs.cmu.edu/~15811/papers/db.pdf) | Automated SQL query-equivalence prover with counterexample input relations and proof checking. The VeriEQL paper reports a Cosette counterexample it considered spurious in one benchmark; this is a paper-reported observation, not an independent reproduction here. |
| QED | [Project README](https://github.com/qed-solver) | Describes a query-equivalence prover and disprover; the README notes the prover can return false negatives and the disprover can return false positives. Countertrace does not attempt general relational equivalence. |
| SQLancer (NoREC, TLP) | [README](https://github.com/sqlancer/sqlancer/blob/main/README.md) | Generates DBMS tests and uses multiple bug-finding oracles, including NoREC; the project documents TLP as another oracle. The local corpus's NoREC/TLP-style row is a simplified SQLite divergence harness, not SQLancer. |
| Gulliver MCP | [Repository](https://github.com/laaielichter/Gulliver) — README unverified | Countertrace is a narrow numeric SQL-expression gate with bounded SQLite probes and replayable witnesses. Relative feature coverage is unverified. |
| Sqlsure | [README](https://github.com/sqlsure/sqlsure/blob/main/README.md) | README describes deterministic checking against declared semantic facts, CLI/CI, MCP and library interfaces. Countertrace uses executable numeric probes and returns counterexamples; its grammar is much narrower and its broader semantic checks are unproven. |
| WhoDB | [README](https://github.com/clidey/whodb/blob/main/README.md) | README describes a self-hosted database workspace with browse/edit/query features, schema graph, CLI and MCP. Countertrace is a verifier gate, not a general database workspace or client. |
| DataKitchen TestGen | [README](https://github.com/DataKitchen/dataops-testgen/blob/main/README.md) | README describes profiling, generated data-quality tests, scheduled monitoring, UI, REST API and MCP. Countertrace is narrower: it checks declared numeric transform contracts and does not profile datasets or monitor tables. |
| data-diff | [README](https://github.com/datafold/data-diff/blob/master/README.md) | README describes comparing datasets within or across SQL databases and states that open-source development/support ended in 2024. Countertrace checks a bounded numeric expression against a contract, rather than diffing datasets. |
| dbt-audit-helper | [README](https://github.com/dbt-labs/dbt-audit-helper/blob/main/README.md) | README describes dbt macros for comparing query/relation outputs, rows, counts, columns and schemas. Countertrace does not integrate with dbt and has narrower numeric-expression support; it adds bounded probes and replayable witnesses. |

The only measured real-bug result currently available is the local, frozen
corpus comparison: seven runnable cases, with Countertrace tied with boundary
probing and constant seeding at 7/7 for B=2, 4 and 8. This is a small
shared-author evaluation, not independent evidence or a comparison with any
project in this table. See `REAL-BUG-CORPUS/RESULTS.json` and
`docs/BENCHMARK.md`.

Wave 7 adds a separate change-intent layer: the agent names a permitted region,
then bounded probes check preservation outside it and observed change inside
it. This uses established invariant and equivalence-partition ideas; it does
not claim a new verification algorithm. Residual-risk regions and mutation
based insufficiency witnesses make the probe limit visible. Assumption
fragility, named metamorphic relations, edit-subset minimization, numeric
pipeline localization, receipts and policy enforcement are similarly scoped
tool features. Daikon-style invariant mining, mutation testing, delta
debugging, NoREC/TLP-style oracles, and hash/signature primitives are prior
work. The local implementations and fixtures are project-authored. Wave 7's
mechanism measurements are on authored fixtures; the relational corpus does
not support those metrics.

Bounded SQL verification and counterexample generation are prior art. Countertrace's proposed contribution is the small agent-facing contract: a visible budget, abstention, runnable numeric witness, replayable certificate, repair gate and zero-install browser run. That scope is narrower than the relational verification tools above, and its utility has not been validated with independent users.
