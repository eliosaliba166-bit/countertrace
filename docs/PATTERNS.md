What this page answers: Which agentic workflow patterns does Countertrace combine?
It identifies prior art and links each pattern to a runnable local demonstration.

# Agentic patterns and differentiation

Countertrace combines existing ideas into one bounded change workflow. This is a combination claim, not a claim of being first. `COMPARISON.md` is the source for the project-by-project scope statements; those notes are not independent reproductions.

| Pattern | Prior art acknowledged | What this combination adds | Runnable local demo |
|---|---|---|---|
| Independent verifier with abstention | VeriEQL, Cosette, SQLancer | A small deterministic gate sits between a proposing role and a repair role; unsupported/insufficient results stop the loop. | `npm run orchestrate` |
| Change-intent contracts | VeriEQL, Cosette, Sqlsure | A declared change region is paired with preservation checks and an agent-facing stop state. | `node countertrace-cli.mjs arena` |
| Earned autonomy ladder | ClawComp-style gates; no equivalence claim | A verified local ledger derives L0/L1/L2 and routes approval to review or bounded autonomy. | `node countertrace-cli.mjs trust honest` |
| Conditional approval with revocation | ClawComp-style gates | Recorded assumptions can be monitored and a local approval revoked when a declared condition breaks. | `node approval-test.mjs` |
| Hold-out anti-gaming | SQLancer, TestGen and mutation testing | A repair is challenged on hold-out inputs before the combined workflow records approval. This reduces one fixture gaming pattern, not all gaming. | `node countertrace-cli.mjs arena` |
| Residual-risk accounting | VeriEQL, Cosette and data-diff | A bounded result keeps untested scope visible alongside its evidence and stop reason. | `node countertrace-cli.mjs arena` |
| Signed receipts | Standard hash/signature and supply-chain attestations | A local receipt binds the bounded run to the same agent gate and ledger trail; it does not prove signer identity or expand coverage. | `node --test agent-arena-test.mjs` |

The names describe combinations in this project. Prior-art descriptions are taken from `COMPARISON.md`; unsupported feature comparisons remain labelled there as unverified.

Additional prior-art boundaries: Gulliver is listed in `COMPARISON.md` with its README status marked unverified; WhoDB is described there as a database workspace; DataKitchen TestGen as generated data-quality testing; and data-diff as dataset comparison. Cite-Before-Act and ClawComp-style gates are acknowledged as agent gating patterns. Countertrace does not claim these systems lack overlapping features; the contribution stated here is their combination with bounded SQL evidence, an abstaining verifier, and ledger-derived autonomy in this local workflow.
