What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# Security and privacy review

## Method

Reviewed the static browser asset manifest, content security policy, the local
browser server, CLI and MCP entry points, temp-directory handling in packaged
tests, and the third-party inventory. Rebuilt the static site and verified its
SHA-256 inventory. Checked browser unit and worker integration tests offline.
Scanned tracked text files for AWS/GitHub/Stripe-shaped credentials, private
key headers, email addresses, IBAN/SWIFT/account-number markers and Windows
user paths. The scan returned no matches after replacing the local paths in
three historical notes/transcripts with `%USERPROFILE%` placeholders.

## Results

- The browser page sets `default-src 'none'`, with scripts, workers and network
  connections limited to same-origin; it permits no analytics or remote API.
- The browser site's PGlite and sql.js assets are vendored. The site contains
  no font files; it uses system fonts.
- The MCP server uses stdio. Its tool tests exercise verification and resource
  reads; no write tool is advertised.
- CLI-generated files are restricted to the operating-system temp directory.
  Explicit `--out` paths outside it, including paths that traverse a link
  outside it, are rejected. The default `scan` report directory is temporary.
- The existing offline package test creates and removes a temporary install.
  The application itself may read user-selected local inputs.
- Third-party components and their recorded versions/licenses are listed in
  `THIRD-PARTY.md`; the static site's bundled runtime license files are present.
- This pattern scan does not detect every credential format, infer whether
  ordinary names or fixture data are personal, or inspect binary media.
- The CLI has explicit output commands that can write to a caller-selected
  path. It is not confined to the operating-system temp directory. The MCP
  tools do not advertise file writes, but they do not sandbox the host process.

## Limits

Static inspection and local tests do not establish resistance to malicious
dependencies, compromised operating systems, or hostile local code. The local
server is not configured for public exposure. The temp-directory output check
does not sandbox reads or arbitrary code run by a caller outside Countertrace.
