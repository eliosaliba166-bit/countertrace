What this page answers: How were local contract suggestions judged?
The rubric is fixed before the five-model run and counts misses explicitly.

# Contract suggestion rubric (frozen before evaluation)

The evaluation runs the existing `suggestContracts` function on outputs from the five vendored public jaffle_shop model SQL files executed locally over their bundled seed rows. It does not execute dbt or claim warehouse semantics.

**Judged sensible:** (1) a `uniqueness` suggestion for the declared grain key of that model, or (2) a `non-negative` suggestion for an amount/count field when every returned sample value is numeric and non-negative. This is a sample-level plausibility judgment only. A passing suggestion is not a verified contract.

**Refuted:** a suggestion whose current implementation reports `status: refuted` on the complete returned sample. This does not mean a sound business contract was disproven.

**Misses:** the five authored contract categories in `EXTERNAL-AUDIT/JAFFLE-CONTRACTS.json` that have no matching candidate kind. A uniqueness candidate may match the no-join-duplication grain criterion. Decimal conversion, aggregate equality, and distinct-count semantics require relational/formula suggestions the current candidate generator does not produce and count as misses.

Freeze hash is over ordered model names, output column names and the exact ordered suggestion records. Results are reported only for this five-model local fixture run.
