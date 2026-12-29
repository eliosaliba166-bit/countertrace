What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# dbt unit-test export

Countertrace exports a `unit_tests` collection with one test object, `model`, a `given` list containing an `input: ref(...)` and `rows`, and an `expect.rows` result. This follows dbt's documented model/input/output shape for unit tests and its inline dictionary row format. See the [dbt unit tests reference](https://docs.getdbt.com/reference/resource-properties/unit-tests?version=1.12) and [supported data formats](https://docs.getdbt.com/reference/resource-properties/data-formats?version=1.12).

The model name, input model name and output column are placeholders or generic defaults. Replace them to match the host project and include all required upstream inputs and columns. The local test checks the generated shape and safe identifier rules only. No dbt command was run, and this output has not been validated against a particular adapter or dbt version.
