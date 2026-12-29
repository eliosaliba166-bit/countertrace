# Countertrace

**Trust the evidence. Not the agent.** Countertrace is a local SQL verification layer for agents. It checks bounded SQL changes, returns executable counterexamples, and records why a change passed, was blocked, refused, or abstained.

## 60-second quickstart

Requires Node.js 24 or newer. Run the guided local example, then try the inspectable three-role loop:

```sh
npm run demo
npm run orchestrate
```

`npm run orchestrate` uses labelled scripted Author and Repair roles around the deterministic Countertrace gate. See [architecture](ARCHITECTURE.md). Tests: `npm test`.

## Evidence

20 reviewed, 7 runnable, 8 not runnable, 5 excluded. The comparison below uses the seven runnable cases; Wilson intervals are across those seven cases.

| Policy | B=2 detections (Wilson 95%) | B=4 detections (Wilson 95%) | B=8 detections (Wilson 95%) |
|---|---:|---:|---:|
| Countertrace deterministic path | 7/7 (64.57–100.00%) | 7/7 (64.57–100.00%) | 7/7 (64.57–100.00%) |
| Random probing (100 seeds) | 7/7 (64.57–100.00%) | 7/7 (64.57–100.00%) | 7/7 (64.57–100.00%) |
| Boundary-value probing | 7/7 (64.57–100.00%) | 7/7 (64.57–100.00%) | 7/7 (64.57–100.00%) |
| Constant-seeding | 7/7 (64.57–100.00%) | 7/7 (64.57–100.00%) | 7/7 (64.57–100.00%) |
| NoREC/TLP-style oracle | 4/7 (25.05–84.18%) | 5/7 (35.89–91.78%) | 5/7 (35.89–91.78%) |

- **Real-bug sample:** Countertrace, boundary probing, and constant-seeding each found 7/7 runnable cases. This is a small shared-author tie, not superiority evidence. [Results](REAL-BUG-CORPUS/RESULTS.json)
- **Jaffle:** five public source models. Snapshot and relational checks flagged 24/24 authored mutations, with 24/24 overlap. Across 48 executions, each flagged 44; 0 disagreements, 4 neither. Snapshot used no expected expression. [Frozen mutations](WAVE21-MUTATION-FREEZE.json) ? [Snapshot results](WAVE21-SNAPSHOT-EVALUATION.json)
- **Contract suggestions:** five local model outputs yielded 55 suggestions; 18 were sample-refuted, 11 met the written plausibility rubric, and four of five authored contract categories were missed. [Rubric](docs/SUGGESTION-RUBRIC.md) · [Results](WAVE21-SUGGESTION-EVALUATION.json)
- **Governance fixture:** 5/25 false approvals without hold-out/risk checks and 0/25 with them. [Evidence and intervals](GOVERNANCE-EFFECTIVENESS-RESULTS.json)

These are bounded local fixtures, not customer results or production guarantees. More exact scope and evidence links are in the [claims map](docs/CLAIMS-MAP.md).

## How it works

An author proposes a SQL change. A deterministic planner and local checker compare bounded probes with a declared contract. The gate returns evidence or abstains; a separate repair role can propose a fix. A local ledger records outcomes and derives the actor’s trust level. The browser arena and default orchestration roles are scripted; an optional shell-command adapter can invoke an external CLI agent.

## Limits

The numeric grammar and selected relational workflows are restricted. A sampled match does not prove untested behavior. Universal schema enforcement and exclusive registry routing are not implemented. There is no hosted service, SSO, tenancy, SOC 2, customer study, or measured ROI. The local gate can be bypassed outside an integrated mandatory control. See [known limits](docs/KNOWN-LIMITS.md) and [enterprise status](docs/ENTERPRISE-READINESS.md).

## Third-party and AI disclosure

sql.js 1.13.0 (MIT); PGlite 0.6.4 (Apache-2.0); Fivetran dbt-stripe cases, jaffle, dbt-utils equal-rowcount, and dbt-expectations snapshots (Apache-2.0); DataTrace assets and convert-units (MIT). Exact versions for several snapshots are not retained. No fonts are vendored. Full paths and licences: [THIRD-PARTY.md](THIRD-PARTY.md).

OpenAI Codex and Anthropic Claude helped write code and documents under human direction. Default agent demos are scripted, the revenue fixture is simulated, and the Codex CLI session is recorded. Available Git history begins 2026-12-27; latest work is dated 2026-12-28. Devpost paste-ready fields and owner-only steps: [submission checklist](submission/CHECKLIST.md).

Checks report intent violations, assumptions, and untested input regions.

Recorded CLI session: SQL change → `COUNTEREXAMPLE_FOUND` → reverted → `VERIFIED_WITHIN_BOUNDS`. One task, one repair, no MCP; not a benchmark or safety guarantee. Transcript: `submission/recorded-agent-session/raw-agent-run.txt`.


Scale fixture at 100,000 identities, five fresh processes: SQLite 26.234 ms p50; PGlite 2,907.170 ms p50. Not a warehouse workload.
