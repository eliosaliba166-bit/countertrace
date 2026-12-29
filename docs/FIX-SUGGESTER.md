What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# Deterministic fix suggestions

The CLI and MCP suggester rank fixed-rule candidates and return only candidates
that pass the Node SQLite verifier, the browser SQLite WASM runtime, and the
hidden hold-out check. Every returned candidate says
`suggestion: needs human or agent sign-off`. The second runtime uses SQLite
WASM; it is a separate runtime check, not a different SQL dialect or DBMS.

On the guided pricing fault, 1 candidate passed all checks: replace the
localized suspect branch with the contract's expected expression. The browser
demo runs the same candidate against the counterexample and 12 near/far
hold-out probes.

`node countertrace-cli.mjs suggest-real-bugs` measured all 7 runnable cases in
the frozen real-bug corpus. 0 of 7 received a passing suggestion. Each miss is
listed because those corpus records contain prose contracts or fragments, not
executable local fixture contracts. This is not a claim that the cases are
unrepairable.
