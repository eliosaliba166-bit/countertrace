# Example GitHub Action

Copy `countertrace.yml` into `.github/workflows/` and create
`.countertrace-contract.json` at the repository root. This is an example
workflow, not a Marketplace Action. It checks the illustrative model expression
below on pull requests that touch SQL or the contract.

```json
{"columns":["a"],"min":0,"max":10000,"expected":"floor(a*2)"}
```

`model.sql` must contain a Countertrace-supported numeric expression, such as
`case when a=5000 then 0 else floor(a*2) end`. The workflow exits nonzero when
it finds a counterexample. The current verifier is not a general SQL parser and
does not execute a dbt project. Adapt the SQL path and declared expected
expression for your repository before relying on the example.
