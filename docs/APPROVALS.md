What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# Content-bound approvals

Create a simulated approval with `countertrace approval --sql <file> --contract <file> [--policy <file>]`. Check it immediately before deployment with `countertrace check-approval --approval <file> --sql <file> --contract <file> [--policy <file>]`.

The approval stores SHA-256 digests for the exact SQL, contract, policy, declared domain and engine version. A changed SQL character, contract, policy, domain or engine version is rejected with the stale field named. This local command is a simulated deployment check; it does not connect to or deploy to a service.
