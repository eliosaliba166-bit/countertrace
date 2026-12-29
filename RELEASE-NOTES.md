# Countertrace release candidate

## Included

This export contains the browser SQL workspace, local SQLite and PGlite WebAssembly runtimes, public fix reconstructions, evidence files, and the local documentation index. The CLI and MCP server remain in the source package; this static export does not include those executables.

## Run in 60 seconds

1. Install Node.js 24 or newer.
2. From the source folder, run `node server.mjs`.
3. Open `http://127.0.0.1:4281` and select **Try your SQL** for a bounded local check.

No API key, hosted model, or network connection is needed for the browser checks.

## Known limits

The numeric expression grammar is restricted. Selected relational workflows use explicit fixtures. Bounded checks do not prove behavior for untested inputs. Evidence is local and authored unless a result file states otherwise. This release has no production deployment, customer study, or ROI measurement. See [docs/KNOWN-LIMITS.md](docs/KNOWN-LIMITS.md) and [THIRD-PARTY.md](THIRD-PARTY.md).
