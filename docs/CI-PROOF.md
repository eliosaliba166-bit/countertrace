What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# Local CI gate proof

The reproduction uses the real `countertrace-cli.mjs scan` command and the composite action command shape (`scan <project> --base <ref> --out <directory>`) in a temporary Git repository. The base commit contains an approved SQL model and an explicit fixture contract. A pull request commit doubles the amount and is blocked with exit code 1; SARIF 2.1.0 and Markdown are saved. A follow-up commit restores behavior with an equivalent `amount + 0` expression, passes with exit code 0, and writes a passing scan report as the local evidence receipt.

This ran locally in a temporary repository. It did not run on GitHub. Commit hashes and timestamp are recorded in [`blocked-run.json`](ci-proof/blocked-run.json) and [`passing-run.json`](ci-proof/passing-run.json). Replay and verify with `node --test docs/ci-proof/ci-proof-test.mjs`.
