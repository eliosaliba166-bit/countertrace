What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# First-click proof

Measured locally with `node first-click-browser-test.mjs web-deploy/site`. The script launches a fresh headless Edge profile, confirms that `localStorage` starts empty, serves only the local build, clicks **Check the AI’s change**, replays the counterexample, downloads the bounded numeric certificate produced by the page, and invokes the independent certificate checker as a separate Node process.

| Step | Measured time |
|---|---:|
| Page load to complete | 239.0 ms |
| Click to revenue verdict and money consequence | 144.0 ms |
| Counterexample replay action | 4,987.9 ms |
| Click through certificate download and independent check | 5,720.1 ms |

The revenue verdict was **$1.00 expected, $2.00 reported, $1.00 overstatement**. The click-to-verdict requirement passed (under 3 seconds). Certificate check passed with one recorded numeric probe. The certificate is the bounded numeric check exposed by the page; the replayed revenue incident is a separate authored relational fixture.

This `file://` run transferred 0 network bytes and had a 280 ms largest-paint proxy. Edge was launched for this check with `--allow-file-access-from-files`; a normal browser profile was not verified. The browser emitted 0 JavaScript exceptions and made 0 off-origin requests. These timings are one run on this laptop, not a latency distribution. Regenerate with `COUNTERTRACE_FILE_URL=1 node first-click-browser-test.mjs web-deploy/site`; the script writes [`FIRST-CLICK-RESULTS.json`](../FIRST-CLICK-RESULTS.json). No network services were used.

The separate local-server sub-path run at `/countertrace/demo/` also produced the revenue verdict, replay, and independently checked certificate: 397.1 ms load, 105.8 ms click-to-verdict, and 2,573.2 ms through certificate check, with 0 off-origin requests. Its full result is [`FIRST-CLICK-SUBPATH-RESULTS.json`](../FIRST-CLICK-SUBPATH-RESULTS.json). Run with `$env:COUNTERTRACE_BASE_PATH='/countertrace/demo/'; node first-click-browser-test.mjs web-deploy/site` in PowerShell. Both runs used a fresh headless Edge profile and the authored local fixture.
