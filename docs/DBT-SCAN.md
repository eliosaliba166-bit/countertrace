What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# dbt project scan

`node countertrace-cli.mjs scan <project> --all` scans every `.sql` model.
Use `--base <git-ref>` to scan changed model files. The command writes
`countertrace-scan.sarif` and `countertrace-scan.md` into the project.

An explicit `countertrace.contracts.json` entry maps a model path to a
reference `expectedSql` and bounded SQLite fixture tables. The SQL and
reference query execute against the same fixture. `COUNTEREXAMPLE_FOUND`
causes exit code 1. A model without a contract is `ABSTAINED` and says
`inferred, review`; Countertrace does not invent expected behavior. SQL forms
outside the relational fixture runner's supported set are reported as
`UNSUPPORTED` with a reason. The fixture scan is a finite SQLite check, not a
dbt build and not a warehouse or cross-engine execution.

The authored `examples/dbt-sample/` includes one deliberately broken model;
`node countertrace-cli.mjs scan examples/dbt-sample --all` observed fan-out
revenue of 300 versus the reference 150 and exited 1. The pre-commit config,
pre-push example and root composite GitHub Action wrap this command.

External audit availability was measured in the supplied `EXTERNAL-AUDIT/`
directory: 0 real `.sql` model files were present, so the measured supported
and unsupported counts are both 0. This is an availability count, not a
successful external project audit.
