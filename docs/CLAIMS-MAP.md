What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# Claim to evidence map

This map covers the five public surfaces named in Wave 17. Each row names the
supporting artifact and the exact result it supports. Counts are bounded to the
reported fixture or run; they do not describe a population.

| Public surface and claim | Exact result | Supporting evidence |
|---|---:|---|
| README: real maintainer-fix comparison | 7/7 for each of three policies | `REAL-BUG-CORPUS/RESULTS.json` |
| README: Wave 14 model and mutation result | 5/5 models; 24/24 authored mutations | `JAFFLE-CONTRACT-EVIDENCE.json`, `EXTERNAL-AUDIT/RESULTS-V3.json` |
| README: governance false approvals | 5/25 ungated; 0/25 gated | `GOVERNANCE-EFFECTIVENESS-RESULTS.json` |
| README: scale p50 at 100,000 candidates | SQLite 26.234 ms; PGlite 2,907.170 ms | `SCALE-RESULTS.json` |
| Site hero and evidence strip | 7/7 tie; 5/5 models; 24/24 authored mutations; 5→0 governance count; 26.2 ms SQLite; one blocked CI fixture | `browser/index.html`, `EXTERNAL-AUDIT/RESULTS-V3.json`, `REAL-BUG-CORPUS/RESULTS.json`, `GOVERNANCE-EFFECTIVENESS-RESULTS.json`, `SCALE-RESULTS.json`, `docs/ci-proof/blocked-run.json` |
| Devpost overview and measured results | 7/7 real-fix tie, 5/5 models, 24/24 mutations, 5/25 to 0/25 governance result and local scale result | `submission/DEVPOST-TEXT.md`, `REAL-BUG-CORPUS/RESULTS.json`, `EXTERNAL-AUDIT/RESULTS-V3.json`, `GOVERNANCE-EFFECTIVENESS-RESULTS.json`, `SCALE-RESULTS.json` |
| Devpost demo and scope | Revenue fixture, deterministic verifier, receipt flow, unsupported scope and deployment limits | `submission/DEVPOST-TEXT.md`, `browser/index.html`, `browser/try-sql.html`, `docs/THREAT-MODEL.md` |
| Five sentence pitch | Product scope, propose/check/repair flow, bounded evidence and governance outcome | `submission/FIVE-SENTENCE-PITCH.md`, `README.md`, `ARCHITECTURE.md` |
| `submission/JUDGE-QA.md`, questions 1–3 | Bounded workflow, duplicate-join fixture and absence of ROI evidence | `REAL-BUG-CORPUS/RESULTS.json`, `submission/DEVPOST-TEXT.md`, `docs/KNOWN-LIMITS.md` |
| `submission/JUDGE-QA.md`, questions 4–6 | Deterministic verifier, 7/7 tie and hold-out scope | `REAL-BUG-CORPUS/RESULTS.json`, `GOVERNANCE-EFFECTIVENESS-RESULTS.json`, `docs/THREAT-MODEL.md` |
| `submission/JUDGE-QA.md`, questions 7–12 | Local CLI/browser/MCP boundaries, receipt scope and enforcement limits | `README.md`, `docs/MCP.md`, `docs/THREAT-MODEL.md`, `docs/KNOWN-LIMITS.md` |
| `submission/JUDGE-QA.md`, questions 13–15 | Governance counts and intervals; scale p50; no measured business return | `GOVERNANCE-EFFECTIVENESS-RESULTS.json`, `SCALE-RESULTS.json`, `docs/KNOWN-LIMITS.md` |

The automated audit checks the required surface inventory, source existence,
numeric result tokens, and banned absolute or superiority claims. Reviewers
should read the evidence files for fixture design and limits before reusing a
number.

## Wave 22H checked claims

| Final delivery verification | Fresh Edge first-click flow and separate certificate check passed from `file://` and an HTTP sub-path; zero off-origin requests in both runs | `FIRST-CLICK-RESULTS.json`, `FIRST-CLICK-SUBPATH-RESULTS.json`, `docs/FIRST-CLICK.md` |

| Claim | Evidence | Limit |
|---|---|---|
| Generated static site passes 72/72 implemented static checks across 12 pages | `docs/SITE-AUDIT.md`, `audit-site.mjs`, generated `web-deploy/site/` | The current checker does not cover all requested labels, landmarks, heading, canonical, tap-target, console, offline-network or paint checks; X1 remains incomplete |
| CLI and MCP tests emit one redacted JSONL check event | `cli-observability-test.mjs`, `mcp-observability-test.mjs` | Browser log export is wired only to the primary expression check; all browser check paths are not covered |
| Parallel performance is not measured | `docs/KNOWN-LIMITS.md` | Existing scheduler-only identity timings do not describe Countertrace checks |
| The browser does not claim offline reload or update-notice support | `docs/KNOWN-LIMITS.md`, `browser/sw.js` | Zero-network reload, second-engine cache use and update notice were not proven by the required headless test |


## Wave 18 recorded session

The one Codex CLI run is sourced to `submission/recorded-agent-session/LIVE-RUN-README.md` and `submission/recorded-agent-session/raw-agent-run.txt`. Public wording is checked by `wave18-claims-audit.mjs`; it remains one recorded task, one repair, CLI only, not a benchmark or safety guarantee.

## Wave 19 additions and scope

| Surface | Claim | Evidence |
|---|---|---|
| CLI `ledger` / `trust`, arena and MCP `get_agent_trust` | Level, reasons, events and chain head are derived from the verified local ledger; the arena contains five scripted actors | `governance-ledger.mjs`, `agent-arena.mjs`, `wave19-test.mjs` |
| Browser Wave 19 panel | Displays generated local arena ledger and authored semantic/suggestion fixtures; tampering interaction is illustrative | `browser/app.mjs`, `browser/evidence/arena-ledger.json`, `browser/evidence/wave19-examples.json` |
| Snapshot CLI/module | Canonical response-array digests are stable and report changed region IDs on the supplied region fixture | `semantic-snapshot.mjs`, `wave19-test.mjs` |
| Certificate snapshot | Numeric probe responses are grouped by risk-map region and the snapshot is covered by certificate integrity and independent-checker reconstruction | `wave5.mjs`, `verify-certificate.mjs`, `wave5-test.mjs` |
| Contract suggestion CLI/module | Sample-row candidates are labelled for review and include refutation examples; no auto-trust | `contract-suggestions.mjs`, `wave19-test.mjs` |
| Wave 20 CLI observability | CLI `check` writes one event per invocation to an explicitly requested JSONL file; `--explain` reports verdict, elapsed time, budget and policy; `metrics` summarizes checks, verdict counts, latency percentiles and refusals | `countertrace-cli.mjs`, `observability.mjs`, `cli-observability-test.mjs` |
| Wave 20 first-load budget | One clean local Edge run measured 116,953 transferred bytes, 335.3 ms load completion, 376 ms largest-paint proxy and 99.6 ms click-to-verdict; second engine, docs and charts absent from first-path requests | `FIRST-CLICK-RESULTS.json`, `docs/PERFORMANCE.md`, `performance-budget-test.mjs` |
| Wave 20 parallel helper | A cancellable chunk-stream helper is unit-tested; the separate raw timing table measures Node worker scheduling on an identity predicate, not Countertrace SQL speedup | `parallel-check.mjs`, `parallel-check-test.mjs`, `PARALLEL-RESULTS.json`, `SCALE.md` |
| Wave 20 site audit | Static checks measured 35/54 pass over nine generated pages; remaining metadata, favicon and absolute-link failures are listed in the report. No Lighthouse or browser accessibility claim is made. | `audit-site.mjs`, `docs/SITE-AUDIT.md` |
| Schema, registry, reliability documentation | Fixture tests cover helper behavior and synthetic named-state mappings; these are not evidence of universal schema enforcement, full registry routing, or end-to-end failure containment | `docs/SCHEMAS.md`, `ARCHITECTURE.md`, `docs/RELIABILITY.md`, `wave19-test.mjs` |
| Wave 21 repository and Devpost disclosure | Component licence/version limits, AI coding tools, observable build window, and scripted/recorded demo labels | `THIRD-PARTY.md`, `submission/DEVPOST-TEXT.md`, `submission/CHECKLIST.md`, `r6-disclosure-test.mjs` |
| Wave 21 scripted orchestration | Author → Countertrace verifier → Repair with explicit message/state trace, ledger outcome, and timeout/failure/cap abstention | `orchestrator.mjs`, `orchestrator-test.mjs`, `ARCHITECTURE.md` |
| Wave 21 pattern differentiation | Existing patterns and prior art described as a combination; no first-invention claim | `docs/PATTERNS.md`, `COMPARISON.md` |
| Wave 21 business and enterprise status | Buyer and price statements are hypotheses; checklist distinguishes done from not done | `docs/BUSINESS-CASE.md`, `docs/ENTERPRISE-READINESS.md` |
| Wave 21 semantic snapshots | Snapshot and contract check each flagged 24/24 frozen mutations at least once; 24 overlap, 0 mutation misses. At execution level each flagged 44/48, overlap 44, disagreement 0, neither 4. Snapshot uses output rows without an expected expression. | `WAVE21-MUTATION-FREEZE.json`, `WAVE21-SNAPSHOT-EVALUATION.json`, `EXTERNAL-AUDIT/real-jaffle.mjs` |
| Wave 21 contract suggestion evaluation | Five public model SQL files executed locally; 55 suggestions, 18 refuted by sample, 11 judged sensible by frozen rubric, four of five authored contract categories missed | `WAVE21-SUGGESTION-EVALUATION.json`, `docs/SUGGESTION-RUBRIC.md`, `evaluate-jaffle-suggestions-wave21.mjs` |
