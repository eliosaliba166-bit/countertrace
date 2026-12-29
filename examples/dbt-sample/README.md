# Countertrace dbt sample

This tiny dbt-shaped project and its SQL are authored for Countertrace. It is
provided under the repository's MIT license. The revenue model intentionally
joins customer rows without deduplicating the key, so the included fixture
creates fan-out and the scan reports a counterexample.

Run from the Countertrace repository root:

```sh
node countertrace-cli.mjs scan examples/dbt-sample --all
```

The command exits 1 for the deliberate counterexample and writes SARIF and
Markdown reports into this project folder.
