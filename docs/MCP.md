What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# MCP surface

The stdio server advertises read-only, idempotent, non-destructive tool hints, rejects unknown input fields, enforces declared top-level field types, enums, lengths, item counts and numeric bounds, and exposes the local corpus and active policy through `resources/list` and `resources/read`. `prompts/list` includes `review_sql_change`. Every tool has its own output schema. The server does not write files; traces remain in memory.

`verify_sql_transform` and `verify_relational_contract` run in cancellable worker threads. When the caller supplies `_meta.progressToken`, the server emits queued, running and completed progress notifications. A matching `notifications/cancelled` terminates the worker and returns JSON-RPC error `-32800`. Other short tools remain synchronous and do not advertise active cancellation. SQLite operations already executing inside a worker are stopped by terminating that worker; this is process isolation, not a promise of a transactional rollback against external storage because these checks use private in-memory databases.

The transport and worker behavior were checked by `mcp-surface-test.mjs` and `mcp-cancel-test.mjs`, including output schema presence, progress-token routing and a cancelled in-flight request.

CLI incremental verification is available as `countertrace reverify --input models.json --cache prior-cache.json --out next-cache.json`. It reuses entries only when SQL, reference, fixture, dependencies and engine match; changing a model invalidates its dependent descendants. In a 100-model, 100-row authored fixture, one changed independent model rechecked 1 model and reused 99. Across 20 trials, the measured median was 75.492 ms for a full re-run and 6.499 ms incrementally (11.62×); see [`WAVE11-INCREMENTAL-RESULTS.json`](../WAVE11-INCREMENTAL-RESULTS.json). This fixture does not measure a production project.
