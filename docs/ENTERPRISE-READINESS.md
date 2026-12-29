What this page answers: Which enterprise controls exist today?
Each status links to evidence or says plainly that the control is not done.

# Enterprise readiness checklist

| Control | Status | Evidence / limit |
|---|---|---|
| SSO | Not done | No identity provider integration. |
| Audit log export | Not done | Local signed receipts are not a managed export service. |
| Secrets handling | Not done | The local process inherits caller environment and operating-system permissions. |
| Tenancy and isolation | Not done | No hosted multi-tenant service exists. |
| Data residency | Not done | No hosted deployment or residency controls exist. |
| SOC 2 | Not done | No audit or certification. |
| Deny-by-default guardrails | Done for documented local policy decisions | [`policy.example.json`](../policy.example.json), [`wave7.mjs`](../wave7.mjs), and [`docs/THREAT-MODEL.md`](THREAT-MODEL.md). This is not a universal enforcement boundary. |
| Per-check budgets | Done for bounded local checks | [`wave5.mjs`](../wave5.mjs) and [`docs/PERFORMANCE.md`](PERFORMANCE.md). No hosted per-caller quota service. |
| Receipts | Done for local checks | [`certificate.schema.json`](../certificate.schema.json), [`verify-certificate.mjs`](../verify-certificate.mjs), and [`docs/RELIABILITY.md`](RELIABILITY.md). A receipt authenticates recorded evidence, not signer identity. |

The design for a hosted service is described as a hypothesis in [`BUSINESS-CASE.md`](BUSINESS-CASE.md). Do not interpret this checklist as production certification.
