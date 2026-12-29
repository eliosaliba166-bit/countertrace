What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# Schema versions

Persisted formats in `schemas/` use integer `schemaVersion` values. Version 1 is the only supported format in this release. Readers must reject absent, malformed, or unknown versions with a clear error; they must not guess future semantics. Compatible optional fields may be added within a version. A change that alters meaning or required structure increments the version. Keep a fixture for each supported major version and migration code only when its transformation is deterministic and tested. The certificate format remains described by the root `certificate.schema.json`; its producer writes version 1 and its verifier rejects other versions.

The Wave 18 schema files establish versioned format contracts, but do not yet constitute complete JSON Schema validation for every existing producer/consumer. In particular receipt, policy, approval, intent and attestation schemas currently enforce the version envelope only. `schemas/schemaVersion.mjs` provides the version gate and a bounded validator for the JSON Schema keywords used by these files. `wave19-test.mjs` exercises malformed and future contract fixtures; this is not yet a producer/consumer fixture matrix.

| Record | Schema | Enforcement path | Current coverage |
|---|---|---|---|
| contract | `schemas/contract.schema.json` | `validateRecord` helper; focused fixture test | helper tested, not wired to every caller |
| probe trace | `schemas/probe-trace.schema.json` | version gate | version envelope only |
| receipt | `schemas/receipt.schema.json` | version gate | version envelope only |
| certificate | `certificate.schema.json` | certificate verifier | legacy verifier checks integrity and version |
| policy | `schemas/policy.schema.json` | `validatePolicy` in `wave7.mjs` | domain validator; schema gate not universal |
| approval | `schemas/approval.schema.json` | `checkApproval` | required approval and content hashes; versions 1 and 2 |
| change intent | `schemas/change-intent.schema.json` | intent checker | checker-specific; schema gate not universal |
| attestation | `schemas/attestation.schema.json` | `checkAttestation` | checker-specific; schema gate not universal |
