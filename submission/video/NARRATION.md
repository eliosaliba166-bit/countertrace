# Final narration — 2:30

**0:00–0:18 — A silent error reaches a decision**  
On screen: `frames/blocked-change.png`; keep the verdict and dollar amounts visible.  
SQL can run without an error and still send the wrong number into a decision. In this local example, duplicate customer rows double reported revenue. Countertrace blocks the change and shows the one dollar difference. This is an authored fixture, not a production incident.

**0:18–0:36 — Recorded agent trace**  
On screen: `frames/evidence-cards-recorded-session.png`; point to the recorded session panel.  
This is one recorded Codex CLI run, not a live session. The agent changed SQL, received COUNTEREXAMPLE_FOUND, removed its change, and ended VERIFIED_WITHIN_BOUNDS. It was one task and one repair, CLI only, with no MCP call. It is not a benchmark or safety guarantee.

**0:36–0:58 — An overfit repair is rejected**  
On screen: `frames/overfit-repair-rejected.png`; show `REPAIR_OVERFITS`.  
Copying a witness into a repair is not enough. The hold-out check rejects this candidate because it fits the observed example and fails another check. This is one authored gate fixture. It does not measure how often agents overfit in practice.

**0:58–1:20 — Approval changes when data changes**  
On screen: `frames/approval-revoked-bad-data.png`; show the revocation and changed amount.  
The local simulation grants conditional approval under a unique-payment assumption. Duplicate payment data arrives, the assumption breaks, and approval is revoked. The example shows the consequence from one dollar to two. This is a simulation, not a deployed control.

**1:20–1:42 — Follow the evidence**  
On screen: `frames/evidence-cards-recorded-session.png`; read the three card headings.  
The evidence links cover five locally built jaffle_shop models and 24 authored mutations, a finite governance comparison with intervals, and the recorded agent trace. These are author-reported local runs. No customer adoption or production risk reduction is claimed.

**1:42–2:04 — State the tie**  
On screen: `frames/evidence-details.png`, then `frames/tie-stated-plainly.png`.  
In the governance fixture, false approvals were five of twenty-five for the fixed-test baseline, four of twenty-five for bounded checks without governance, and zero of twenty-five for the policy-gated fixture. False blocks were zero of twenty-five in all three regimes, so that measure ties. The intervals describe only these fixtures.

**2:04–2:30 — Scale and limits**  
On screen: `frames/evidence-details.png`; point to the SQLite identity row and its scope note.  
One hundred thousand here means a narrow exhaustive integer identity query. SQLite's cold-run median was 26.234 milliseconds. PGlite's was 2,907.170 milliseconds including startup. This is not warehouse-scale evidence. We have not measured customer return, production risk reduction, or review-time savings. The tool helps inspect a suspected error and a repair within declared bounds; customers must establish the business return.

## Regeneration

From the repository root:

```bash
node build-browser-site.mjs web-deploy/site
node verify-browser-site.mjs web-deploy/site
node submission/video/capture-video-frames.mjs web-deploy/site
node verify-wave16-frames.mjs
```

The capture script writes fourteen 1920 × 1080 frames. The verifier decodes each PNG, checks dimensions, and rejects blank or nearly uniform images. The capture script asserts visible state text and viewport bounds for the selected UI elements.
