# Local integrations kit

## VS Code

Add `.vscode/tasks.json` and `.vscode/countertrace.problemMatcher.json` from this folder to a workspace, then run **Countertrace: scan**. SARIF files can be opened with a SARIF viewer extension; the task writes the scan artifacts to an OS temporary directory.

## pre-commit

Copy `.pre-commit-config.yaml` into the repository root and run `pre-commit run --all-files`.

## GitHub Action

Use `uses: OWNER/REPO@v1` after replacing OWNER/REPO with the reviewed repository reference. See the root `action.yml`.

## MCP clients

Use the snippets in `mcp-clients.json`; set `cwd` to the local source checkout. The server exposes local read-only analysis tools.

## Docker

`docker build -t countertrace .` then `docker run --rm countertrace --help`. Docker builds were not run as part of this local kit.
