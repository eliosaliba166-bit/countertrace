What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# Hostile-input robustness

The replay used seed `13001313` and generated 5,000 hostile requests across the actual CLI process, MCP line server, browser worker message path, and standalone certificate checker. Inputs included huge numbers, deep nesting, Unicode, NUL bytes, comments and semicolons, long identifiers, malformed JSON, truncated certificates, and wrong types. Each process call had a five-second deadline.

| Entry point | Inputs | Clear refusal / abstention | Crashes | Timeouts |
|---|---:|---:|---:|---:|
| CLI | 250 | 250 refusals | 0 | 0 |
| MCP server | 2,250 | 2,250 refusals | 0 | 0 |
| Browser worker | 2,250 | 2,250 refusals | 0 | 0 |
| Certificate checker | 250 | 250 refusals | 0 | 0 |
| **Total** | **5,000** | **5,000** | **0** | **0** |

The MCP and browser worker repeated-input batches use one process/runtime; CLI and certificate cases use fresh process invocations. Fuzz output was confined to a temporary directory; the only retained file is the intentional result record. This is a seeded robustness test, not proof against all hostile inputs or every runtime environment.

Replay with `node robustness-fuzz.mjs`. The deadline and outcome assertions are in `node --test robustness-test.mjs`. Machine-readable per-outcome counts are in [`ROBUSTNESS-RESULTS.json`](../ROBUSTNESS-RESULTS.json).
