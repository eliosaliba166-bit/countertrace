What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# Hosted service design (not deployed)

The intended delivery model is a hosted SaaS service. This document describes
a design only; no hosted endpoint or service was deployed for this wave.

## Verification endpoint

Each request would carry the SQL change, explicit contract, fixture or
authorized data reference, caller identity, and requested observation budget.
The endpoint would validate the caller's policy before parsing or executing
SQL, run only allowlisted read-only forms in an isolated worker, and return a
verdict, counterexample when found, and a content-bound receipt.

## Per-caller controls

Budgets would be capped per caller and per request, with limits on SQL bytes,
fixture size, wall time, concurrent workers, and output size. Human-review
policy decisions would stop automated repair. Production data access would
require a separately authorized connector and explicit retention policy.

## Receipts and audit

Receipts would bind SQL, contract, policy, data snapshot reference, engine
version, probe inputs and results. The audit log would chain event hashes and
record policy refusals. A receipt signature would establish file integrity;
identity and authorization would come from the hosted service's authenticated
caller record. Key rotation, retention, tenant isolation, incident response,
and independent security review remain design work.
