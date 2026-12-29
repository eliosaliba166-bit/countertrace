# Devpost paste pack

## Project name

Countertrace

## Elevator pitch (under 200 characters)

Countertrace checks AI proposed SQL changes against bounded evidence, blocks witnessed errors, and records when a conditional approval must be revoked.

## Inspiration

SQL can run successfully and still produce a wrong number that reaches a forecast or dashboard. We wanted reviewers to see a concrete counterexample and the limits of the check before an agent change proceeds.

## What it does

Countertrace runs deterministic checks over declared numeric and selected relational contracts. It can return a counterexample, approve within the tested bounds, refuse unsupported forms, or abstain when evidence is insufficient. A local policy example and receipt checker show recorded evidence and tamper rejection. The guided revenue example is an authored fixture: duplicate customer rows turn $1.00 payment revenue into $2.00 reported revenue. The browser demo is scripted and makes no model calls.

## How we built it

The project uses Node.js, a deterministic SQL checking core, SQLite through sql.js, a locally vendored PGlite panel, a CLI, an MCP stdio server, and a static browser worker. Evidence, fixtures, integration examples, and tests are included for local inspection. OpenAI Codex and Anthropic Claude helped write code and documents under human direction.

## Challenges

The hard part was keeping the claims bounded: unsupported SQL must abstain, a finite passing probe set is not a proof, and a plausible repair can overfit the witness. We also had to distinguish a local simulation and recorded agent trace from deployed controls or customer outcomes.

## Accomplishments

Five local jaffle_shop models built. Countertrace detected 24/24 authored mutations in the stated local fixtures. The finite governance fixture recorded 5/25 false approvals for each ungated baseline and 0/25 for the policy-gated fixture; its intervals and scope are in the evidence. The frozen real-bug corpus is a 7/7 tie among three approaches. SQLite's narrow 100,000-row identity-query p50 was 26.234 ms; PGlite's was 2,907.170 ms including startup. These are author-reported local results, not customer measurements.

## What we learned

Concrete witnesses help explain why a check failed, but they do not establish behavior outside the tested inputs. Hold-out checks can catch one form of overfit without eliminating gaming. A truthful tie and explicit abstention are more useful than a broad superiority claim.

## What is next

The next work is to complete browser verification, wire the worker pool and event coverage through real checking paths, and contract-test each integration command. The remaining release gaps are listed in `docs/KNOWN-LIMITS.md`.

## Built with

Node.js, JavaScript, SQLite, sql.js, PostgreSQL, PGlite, HTML, CSS, Web Workers, Model Context Protocol, dbt jaffle_shop fixtures, OpenAI Codex, Anthropic Claude.

## Try it

- Repository: OWNER-FILLS-URL
- Live site: OWNER-FILLS-URL
- Demo video: OWNER-FILLS-URL
- Local 60-second quickstart: see the repository README.

## Third-party credits

sql.js 1.13.0 (MIT); PGlite / `@electric-sql/pglite` 0.6.4 (Apache-2.0); dbt jaffle_shop source snapshots and listed dbt utility fixtures (Apache-2.0); Fivetran dbt-stripe source cases from PRs 171/164/174 (Apache-2.0); DataTrace static assets (MIT); convert-units (MIT). Exact source versions are not retained for several fixtures and assets. Full notices and sources: `THIRD-PARTY.md`.

## AI coding tools disclosure

OpenAI Codex and Anthropic Claude were used under human direction to write code and documents. The default arena and orchestration roles are scripted; the guided revenue example is a local simulation. One recorded Codex CLI run changed SQL, received `COUNTEREXAMPLE_FOUND`, removed its change, and ended `VERIFIED_WITHIN_BOUNDS`. It was one task, one repair, CLI only, with no MCP call; it is not a benchmark or safety guarantee.

## Team members

OWNER-FILLS-TEAM-MEMBERS

## Image captions

1. `thumbnail-3x2.png` (47,414 bytes) — Countertrace’s product name, “Trust the evidence. Not the agent.”, and the local blocked revenue verdict: $1.00 expected, $2.00 reported, a $1.00 overstatement.
2. `gallery-revenue-verdict.png` (52,106 bytes) — The local revenue verdict and $1.00 to $2.00 consequence, with the authored-fixture limit in frame.
3. `gallery-agent-gate.png` (61,213 bytes) — The local gate’s blocked change and verified repair beside the simulated approval revocation after duplicate payment IDs.
4. `gallery-evidence-tie.png` (61,213 bytes) — Five local models, 24/24 authored mutations, the 7/7 real-bug tie, and bounded governance and scale results.
5. `gallery-certificate-check.png` (91,590 bytes) — The probe witness and receipt checker’s tamper rejection, shown with the tool workflow.

## Exact 2:30 narration

**0:00–0:18 — A silent error reaches a decision**  
On screen: `frames/blocked-change.png`; keep the verdict and dollar amounts visible.  
SQL can run without an error and still send the wrong number into a decision. In this local example, duplicate customer rows double reported revenue. Countertrace blocks the change and shows the one dollar difference. This is an authored fixture, not a production incident.

**0:18–0:36 — Recorded agent trace**  
On screen: `frames/evidence-cards-recorded-session.png`; point to the recorded session panel.  
This is one recorded Codex CLI run, not a live session. The agent changed SQL, received COUNTEREXAMPLE_FOUND, removed its change, and ended VERIFIED_WITHIN_BOUNDS. It was one task and one repair, CLI only, with no MCP call. It is not a benchmark or safety guarantee.

**0:36–0:58 — An overfit repair is rejected**  
On screen: `frames/overfit-repair-rejected.png`; show `REPAIR_OVERFITS`.  
Copying a witness into a repair is not enough. The hold-out check rejects this candidate because it fits the observed example and fails another check. This is one authored gate fixture. It does not measure how often agents overfit in practice.

**0:58–1:20 — Approval changes when data changes**  
On screen: `frames/approval-revoked-bad-data.png`; show the revocation and changed amount.  
The local simulation grants conditional approval under a unique-payment assumption. Duplicate payment data arrives, the assumption breaks, and approval is revoked. The example shows the consequence from one dollar to two. This is a simulation, not a deployed control.

**1:20–1:42 — Follow the evidence**  
On screen: `frames/evidence-cards-recorded-session.png`; read the three card headings.  
The evidence links cover five locally built jaffle_shop models and 24 authored mutations, a finite governance comparison with intervals, and the recorded agent trace. These are author-reported local runs. No customer adoption or production risk reduction is claimed.

**1:42–2:04 — State the tie**  
On screen: `frames/evidence-details.png`, then `frames/tie-stated-plainly.png`.  
In the governance fixture, false approvals were five of twenty-five for the fixed-test baseline, four of twenty-five for bounded checks without governance, and zero of twenty-five for the policy-gated fixture. False blocks were zero of twenty-five in all three regimes, so that measure ties. The intervals describe only these fixtures.

**2:04–2:30 — Scale and limits**  
On screen: `frames/evidence-details.png`; point to the SQLite identity row and its scope note.  
One hundred thousand here means a narrow exhaustive integer identity query. SQLite's cold-run median was 26.234 milliseconds. PGlite's was 2,907.170 milliseconds including startup. This is not warehouse-scale evidence. We have not measured customer return, production risk reduction, or review-time savings. The tool helps inspect a suspected error and a repair within declared bounds; customers must establish the business return.

## UI kit disclosure

The static browser UI uses Tabler Core 1.8.7 CSS under the MIT licence, bundled locally with its licence. It uses no remote fonts or Tabler JavaScript.
