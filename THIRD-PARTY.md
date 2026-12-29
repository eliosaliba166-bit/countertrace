# Third-party components and AI disclosure

| Component | Version / provenance | Licence | Use |
|---|---|---|---|
| sql.js | 1.13.0 (recorded in `browser/BROWSER-ASSETS.json`) | MIT | Browser SQLite WebAssembly runtime; `browser/vendor/sqljs/LICENSE`. |
| PGlite | `@electric-sql/pglite` 0.6.4 (`external-sources/pglite-pack/package/package.json`) | Apache-2.0 | Optional local cross-engine panel; bundled licence at `browser/vendor/pglite/LICENSE`. |
| Fivetran dbt-stripe source cases | PRs 171, 164, 174; no package release version | Apache-2.0 | Minimal authored/reduced fixtures; `browser/vendor/fivetran/LICENSE`. |
| dbt-jaffle sample repositories | Repository snapshots; exact upstream commit IDs are not retained | Apache-2.0 in each vendored repository | Local model and seed fixtures; licences under `vendor/jaffle-shop/` and `vendor/jaffle-duckdb/`. |
| dbt-utils equal-rowcount and dbt-expectations | Vendored source snapshots; exact release metadata is not retained | Apache-2.0 | Test/example macros; licences under their respective `vendor/` directories. |
| dbt-expectations provenance projection | Upstream commit `db3dc81dada4bf987a3beee375978421568a240a` | Apache-2.0 | Minimal manifest/run-result projection; `examples/dbt-expectations-provenance.json`. |
| convert-units | Vendored source snapshot; package release version is not retained | MIT | Unit conversion examples and rebuild helper; `vendor/convert-units/LICENSE.txt`. |
| DataTrace static assets | Vendored source snapshot; exact release metadata is not retained | MIT | Static example assets; `vendor/datatrace-static/LICENSE`. |
| Fonts | None vendored; system font stacks only | Not applicable | Browser UI typography. |
| Runtime / build tools | Node.js standard library; no runtime npm dependencies declared in `package.json` | Node.js licence applies to the runtime | CLI, tests, local static build. |

OpenAI Codex and Anthropic Claude were used to write code and documents under human direction. Human direction included task selection, review, and decisions about what to retain. This disclosure applies to the repository artifacts and should be copied into the Devpost submission.

## Build window

The available Git history begins 2026-12-27 and the latest repository work in this pass is dated 2026-12-28. This is the observable repository build window; source file timestamps may be copied or rewritten and are not used to claim an earlier start. No claim is made about work outside the available history.

## Demo labels

The browser arena, orchestration default roles, sample records, and walkthrough frames are scripted/local fixtures. The recorded agent session is a recorded Codex CLI run, not a live session. The guided revenue example is a local simulation. No hosted production deployment is present. The optional external-command role adapter is real process invocation, but no external agent is invoked by the default demo.

| Tabler Core | 1.8.7 (external-sources/ui-kit/package/package.json) | MIT | Local CSS components in rowser/vendor/tabler/tabler.min.css; no JavaScript or remote fonts. Licence: rowser/vendor/tabler/LICENSE. |
