# Countertrace architecture

## Scripted orchestration loop

`orchestrator.mjs` passes a message and a separate state object through three pluggable roles: Author proposes SQL; the Countertrace gate returns bounded evidence; Repair receives that evidence and proposes a new SQL candidate. Each call is appended to an inspectable trace with role, message, state, and output. The local ledger records rejected rounds and derives the current trust level. The local demo roles are scripted. `commandRole()` adapts an external command-line agent using a configurable shell command, JSON stdin/stdout, and a timeout; the default demo does not invoke an external agent.

```mermaid
sequenceDiagram
    participant A as Author (scripted by default)
    participant G as Countertrace gate
    participant R as Repair (separate role/state)
    participant L as Ledger
    A->>G: proposed SQL + contract
    G-->>R: evidence / counterexample
    R->>G: repaired SQL
    G->>L: bounded outcome
    L-->>A: trust level and stop reason
```

Run `npm run orchestrate` for the scripted three-role path. It exits zero only after a bounded pass. Failure, timeout, and the round cap end in named abstention states.

Countertrace is independent verification and authorization infrastructure for data-engineering agents. The coding agent proposes and repairs SQL; Countertrace runs a deterministic bounded check and returns evidence to the agent or human reviewer.

```mermaid
flowchart LR
  A[Agent proposes SQL and intent] --> G[Policy and contract gate]
  G -->|allowed bounded request| W[Local worker or Node verifier]
  W --> P[Probe planner]
  P --> S[SQLite WASM or Node SQLite]
  P --> PG[PGlite, when cross-engine check is requested]
  S --> E[Compare observations and record trace]
  PG --> E
  E -->|witness, pass, refuse, or abstain| A
  E --> R[Receipt and independent checker]
  R --> H[Human review when evidence or risk requires it]
```

## Components and trust boundaries

- **CLI and MCP stdio server:** share the Node verifier. The MCP transport returns distinct output schemas, reports progress, and can cancel worker-thread checks. The server denies by default and exposes bounded verification, explanation, change-intent, relational, diff, and evidence tools.
- **Browser app:** static same-origin UI with no inference endpoint or analytics. The page sends bounded requests to a Web Worker. SQLite WebAssembly is the default engine; PGlite 0.6.4 is vendored and lazy-loaded only for cross-engine requests. No CDN is required.
- **Verifier:** accepts a restricted numeric expression grammar and selected relational contracts. It validates inputs and budgets, runs the probes, and returns a counterexample or bounded result. It does not execute arbitrary SQL or full dbt projects.
- **Evidence:** probe observations are hash-chained. Local Ed25519 signed receipts can be checked by a separate small checker that replays recorded probes. The signature protects the integrity of that evidence file; it does not identify a person and does not prove untested behavior.
- **Policy and approvals:** tool and SQL allowlists default to deny. Conditional approvals record assumptions and are revoked when monitored data violates them. `HUMAN_REVIEW` is an explicit outcome when configured review conditions apply.
- **Incremental re-verification:** cache keys bind SQL, reference expression, fixtures, dependencies, and engine. Changed models and transitive dependents are rechecked; unchanged valid entries are reused.

## Operational limits

The worker is a browser-origin boundary, not an operating-system sandbox. SQLite and PGlite compare specific bounded fixtures; equal results do not establish dialect equivalence for arbitrary queries. The numeric grammar remains narrow. A pass applies to the probes, fixtures, domain, and engines recorded in its evidence. Mutation, risk, and performance results are local authored demonstrations unless a result file identifies a frozen external corpus.

## Recorded evaluation

The frozen maintainer-fix corpus has 20 reviewed records: 7 runnable in the SQLite wrapper, 8 not runnable there, and 5 excluded as large multi-model changes. Countertrace, boundary probing, and constant-seeding each found 7/7 runnable cases at budgets 2, 4, and 8. This is a tie on a small, shared-author set. The Wave 5 mutation check killed 2 of 3 hand-built mutants at budget 8; one injected boundary branch survived. See [`REAL-BUG-CORPUS/RESULTS.json`](REAL-BUG-CORPUS/RESULTS.json), [`WAVE5-RESULTS.json`](WAVE5-RESULTS.json), [`WAVE11-SCALE.json`](WAVE11-SCALE.json), and [`WAVE11-INCREMENTAL-RESULTS.json`](WAVE11-INCREMENTAL-RESULTS.json) for recorded evidence and methods.

The Wave 7 risk-map fixture partitioned its domain into 3 regions: 1 partly probed and 2 untouched, for 33% region-touch coverage. This reports whether each region was reached by a probe, not whether every value was tested; the numeric declared-region corpus comparison remains one authored fixture and is not comparable to the relational maintainer-fix corpus. See [`WAVE7-RESULTS.json`](WAVE7-RESULTS.json).

## Related work

Countertrace builds on established property-based, boundary-value, mutation, metamorphic, differential SQL testing, and supply-chain attestation ideas. Its intended contribution is the agent workflow joining a bounded verifier to policy, repair, executable witnesses, re-verifiable evidence, and explicit abstention. No new testing-theory or detection-superiority claim is made.

## Delivery status

The repository, CLI, browser build, and local MCP server are implemented. Hosted SaaS is the intended delivery model, not a deployed service. No customer ROI, independent user study, or production behavior has been measured. Source and hosted demo links remain **OWNER-FILLS-URL** placeholders until the project owner provides them.


## Plugin boundaries and decisions

`plugin-registry.mjs` defines runtime boundaries for Engine, Proposer, RepairProposer, Policy and Reporter plugins. Registration checks required methods, rejects duplicate names, and keeps the implementation lookup outside call sites. Current core execution paths are not all routed through this registry yet, and contract tests do not yet run against every SQLite/PGlite, proposer or reporter implementation. This keeps the seam explicit without claiming full plug-in replacement. Trade-off: adapters can be introduced without changing the registry, while each adapter still needs its own contract coverage.
# Wave 19 registry status

```mermaid
flowchart LR
  CLI[CLI / MCP / browser] --> Check[Check pipeline]
  Check --> Registry[PluginRegistry]
  Registry --> Engine[Engine implementations]
  Registry --> Proposer[Proposer / repair proposer]
  Registry --> Policy[Policy]
  Registry --> Reporter[Reporters]
```

The registry currently validates interface method names and supports dummy implementations without core changes. The active check pipeline still calls concrete implementations directly, so this diagram describes the intended seam and the registry boundary, not full runtime routing. There is not yet a shared contract suite for every SQLite/PGlite, proposer, and reporter implementation.

Across three authored synthetic repair fixtures, 1 of 3 repairs passed and 2 of 3 were rejected. This small set is not a production result.

The Wave 7 risk-map fixture covered 3 regions: 1 partly probed and 2 untouched (33% region-touch coverage); the percentage is not a correctness probability. Scale: SQLite identity checks took 26.234 ms p50 and PGlite 2,907.170 ms p50 at 100,000 candidates across five fresh-process trials; this is not a warehouse workload.
