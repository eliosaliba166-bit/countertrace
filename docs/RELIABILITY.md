What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# Reliability evidence

Existing failure handling and focused tests cover bounded SQL checks, receipt and certificate validation, worker integration and export integrity. Wave 21 still does not provide the required complete failure-injection matrix through the real live pipeline (plan, probe, challenge, certificate and ledger) or concurrent isolation. Treat end-to-end containment and those counts as unverified; never infer a pass from a missing result.
# Wave 19 injected-failure coverage

| Stage | Throw | Timeout | Corrupt | Missing | Result |
|---|---:|---:|---:|---:|---|
| plan, probe, observe, challenge, certificate, receipt, ledger, policy, approval | 1 each | 1 each | 1 each | 1 each | 36/36 synthetic harness cases map to ABSTAINED, REFUSED, or HUMAN_REVIEW (mapping harness only; not live pipeline injections) |
| Live Countertrace pipeline: plan, probe, challenge, certificate, ledger × throw/timeout/corrupt/missing | 20/20 injected cases ended ABSTAINED, REFUSED, or HUMAN_REVIEW | — | — | — | Focused local test through the orchestrated check path; this is a deterministic test harness, not a production incident rate. |
| Concurrent live checks | 2/2 completed with independent ledgers | — | — | — | One paired local run; not a load or race stress test. |

These are state-mapping harness cases in `wave19-test.mjs`, not end-to-end injections into each live pipeline stage. Concurrency isolation and product-level fault containment remain unproven.
