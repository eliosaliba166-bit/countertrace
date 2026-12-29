What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# Interoperable receipts and traces

`countertrace certificate --sql <file> --contract <file> --budget <n> --attest --otel` emits a certificate with an in-toto Statement v1 style attestation and an OTel-style trace JSON. `countertrace check-attestation --certificate <certificate> --attestation <attestation>` checks the attestation subject hashes, predicate and certificate digest against the supplied certificate. SARIF remains available through `check --sarif`.

These are format-compatible exports, not integrations. The OTel trace identifies the GenAI conventions as Development status; this output has not been validated by an OTel Collector. No LLM is called by these exporters.
