# Countertrace — evidence before a wrong number reaches a decision

An SQL change can run successfully and still send the wrong number into a forecast, dashboard, or business decision. Countertrace gives autonomous data agents a local gate: agents propose changes, then deterministic evidence decides whether to approve, block, or abstain. If an approved assumption later breaks, the conditional approval is revoked.

The guided authored revenue fixture shows the business exposure directly: a duplicate-customer join turns $1.00 of payment into $2.00 of reported revenue. Countertrace returns the counterexample and checks the repair within the declared fixture. Agents propose. Evidence decides.

## Measured outcomes

Five local jaffle_shop models were built from seed data in SQLite and PGlite. Countertrace caught **24/24 authored mutations** across seed and generated-domain fixtures; equal-budget baselines caught 23/24 with boundary probes, 23/24 with constant seeding, and 22/24 with a fixed seeded random sample. The finite governance cohort recorded false approvals at 5/25 for both ungated baselines and 0/25 with policy-gated checks; Wilson 95% intervals are [0.0886, 0.3913] for the baselines and [0, 0.1332] for the gated fixture. The new cold-run scale benchmark exhaustively checked a narrow 100,000-row identity query: SQLite p50 was 26.234 ms, while PGlite p50 including startup was 2,907.170 ms. These are local authored measurements, not customer outcomes. The frozen real-bug corpus remains a 7/7 three-way tie.

Wave 21 compared output-row snapshots on the five local source models and 24 frozen authored mutations, each on seed and generated-domain fixtures: the snapshot and relational contract check each flagged 24/24 mutations at least once, with 24 overlapping and zero mutation misses. At the 48 individual fixture-run level, both flagged 44, overlapped on 44, disagreed on zero, and neither flagged four. Snapshot comparison did not use the expected SQL expression. A separate suggestion run over the same five model outputs made 55 suggestions; 18 were refuted on the sample, 11 met a written plausibility rubric, and four of five authored contract categories were missed. See the linked evaluation artifacts for scope and rows.

Evidence cards link to the [real models and mutations](../EXTERNAL-AUDIT/RESULTS-V3.json), [governance effectiveness with denominators and intervals](../GOVERNANCE-EFFECTIVENESS-RESULTS.json), and [recorded agent trace visualization](../AGENT-VIDEO-EVIDENCE.json). The trace video is a labelled visualization of executed local records, not a live browser recording.

Countertrace addresses review time spent reproducing a suspected silent error, checking an agent’s repair, and deciding whether evidence is sufficient to proceed. We measured no customer ROI, production risk reduction, or review-time savings. All results are author-reported local runs; fixtures and mutations are labelled, and no adoption claim is made.

![Wave 14 measured real-model, mutation, governance, and PGlite evidence](images/wave14-evidence.png)

## The problem

A SQL transformation can run successfully and still put the wrong number in a dashboard, forecast, or operational decision. Countertrace puts a bounded check between an agent’s proposed change and the next step: a project declares a numeric contract, the verifier runs deterministic SQLite probes, and a mismatch returns the concrete input and result that disagree. Unsupported forms and insufficient evidence fail closed through refusal or abstention.

## What the demo shows

The guided revenue example replays a duplicate-customer join. Two matching customer rows turn a $1.00 payment into $2.00 of reported revenue. The page exposes the dollar difference and join fan-out, then checks the corrected query against the local fixture. A scripted agent gate demonstrates a blocked initial candidate and a bounded repair; the demo makes no model calls. The receipt checker replays recorded evidence independently, and the tamper action shows an edited record being rejected. Policy examples are read-only and deny by default.

The verifier is available as a local CLI, browser worker, and MCP stdio server. MCP progress and cancellation are handled while checks run. A PGlite cross-engine panel runs locally from vendored assets and compares bounded results across SQLite and PostgreSQL semantics. A match is limited to the recorded probes and fixtures.

## Evidence and limits

The frozen corpus has 20 reviewed records: 7 runnable in the local SQLite wrapper, 8 not runnable there, and 5 excluded as large multi-model changes. Countertrace, boundary-value probing, and constant-seeding each found 7/7 runnable cases at budgets 2, 4, and 8. This is a tie on a small, shared-author corpus, not evidence of superior detection. Wave 14 is separate: 5/5 real jaffle models built, 24/24 authored mutations caught, while each equal-budget baseline missed at least one case. Read the [Wave 14 result](../EXTERNAL-AUDIT/RESULTS-V3.json), [frozen contracts](../EXTERNAL-AUDIT/JAFFLE-CONTRACTS.json), [governance ablation](../GOVERNANCE-ABLATION-RESULTS.json), and [PGlite scale measurements](../WAVE14-PGLITE-SCALE.json). The Wave 5 hand-built mutation check killed 2 of 3 mutants at budget 8; one injected boundary branch survived.

A separate Wave 7 authored risk-map fixture divided its domain into 3 regions: 1 partly probed and 2 untouched, or 33% region-touch coverage. That percentage does not mean one third of the values are covered, and this single numeric fixture is not comparable to the relational corpus.

Countertrace supports a restricted numeric expression grammar and selected relational checks, not arbitrary SQL or full dbt projects. A bounded pass is not a proof for untested inputs, other dialects, or production data. Gaming is reduced by hold-out probes, not eliminated. No customer ROI, independent user study, or production deployment has been measured. Hosted SaaS is an intended delivery model, not a deployed service.

## Where the AI is

The AI lives in the coding agent that proposes and repairs SQL. The verifier is deliberately deterministic so the decision can be checked independently. During development, AI coding tools helped implement and review the project; the benchmark inputs, fixtures, and claims are documented in the repository.

## Try it

See the [60-second quickstart](../README.md#60-second-quickstart), or open the hosted demo at **OWNER-FILLS-URL**. Source: **OWNER-FILLS-URL**. Walkthrough: **OWNER-FILLS-URL**.

## Related work

Countertrace builds on established ideas in property-based testing, boundary-value analysis, mutation testing, metamorphic testing, SQL differential testing, and software supply-chain attestations. Its contribution is a workflow that joins bounded checks to agent authorization, executable witnesses, traceable evidence, and explicit refusal or abstention; no new testing-theory claim is made.


Recorded real-agent session: one Codex CLI run changed SQL, received COUNTEREXAMPLE_FOUND, removed the change, then finished VERIFIED_WITHIN_BOUNDS. See [the raw transcript](../submission/recorded-agent-session/raw-agent-run.txt) . It was one task, one repair, CLI only, with no MCP call; it is not a benchmark or safety guarantee.

## Build and component disclosure

OpenAI Codex and Anthropic Claude were used to write code and documents under human direction. Default arena and orchestration roles are scripted; the revenue example is a local simulation; the Codex CLI session is recorded, not live. The available Git history starts 2026-12-27 and latest work is dated 2026-12-28. Third-party components, licences, and version limits are listed in [THIRD-PARTY.md](../THIRD-PARTY.md). Team members, source/demo URLs, and video upload are owner-only Devpost fields; see [submission checklist](CHECKLIST.md).

Third-party components: sql.js 1.13.0 (MIT); PGlite / `@electric-sql/pglite` 0.6.4 (Apache-2.0); Fivetran dbt-stripe source cases from PRs 171/164/174 (Apache-2.0, no package version); dbt-jaffle source snapshots, dbt-utils equal-rowcount macros, and dbt-expectations macros (Apache-2.0, exact source release IDs not retained except the recorded dbt-expectations commit); DataTrace static assets (MIT, exact release ID not retained); convert-units (MIT, package version not retained). No fonts are vendored. Runtime uses Node.js standard library and `package.json` declares no runtime npm dependency.

Commercial hypotheses and limits: [BUSINESS-CASE.md](../docs/BUSINESS-CASE.md). Enterprise control status: [ENTERPRISE-READINESS.md](../docs/ENTERPRISE-READINESS.md). Pattern combination and prior-art boundaries: [PATTERNS.md](../docs/PATTERNS.md).

Across three authored synthetic repair fixtures, 1 of 3 repairs passed and 2 of 3 were rejected. This small set is not a production result.
