# Judge Q&A

## Consultant

**1. What problem does Countertrace solve for a real team?**

It checks whether an agent’s SQL change produces the declared behavior on a bounded set of inputs before the change proceeds. A mismatch gives the reviewer an executable witness and the business consequence when the fixture supports one.

**2. What does the revenue example establish?**

The authored fixture shows a duplicate customer join turning a 100-cent payment into 200 cents of reported revenue. It demonstrates the workflow and does not estimate how often production queries have this fault.

**3. What ROI have you measured?**

No customer ROI or production savings have been measured. The plausible value is preventing wrong numbers from reaching a decision, but the size and frequency of that benefit need customer evidence.

## AI product manager

**4. Where is the AI in this product?**

The AI is in the coding agent that proposes and repairs SQL. Countertrace’s verifier is deliberately deterministic so it can independently check the candidate.

**5. Does the benchmark show better detection than simple methods?**

No: on the small shared-author corpus, Countertrace, boundary probing, and constant-seeding each found 7/7 runnable cases at budgets 2, 4, and 8. The distinction being tested is the workflow around authorization, witnesses, receipts, and abstention, not detection superiority.

**6. How do you handle an agent gaming the probes?**

Hold-out probes are used to reduce overfitting to the initial witness. They do not eliminate gaming, and a determined agent could still exploit gaps in the contract or test process.

## AI product leader

**7. How does this fit an enterprise data stack?**

Today it is a local CLI, browser app, and MCP stdio server with restricted numeric and selected relational checks. Integrating it as a mandatory organization-wide control requires deployment and pipeline policy outside this repository’s demo.

**8. What is the delivery model?**

Hosted SaaS is the intended delivery model, not a deployed service. The current evidence comes from local runs and a static browser build.

**9. What moat or adoption do you claim?**

No moat, customer adoption, or production advantage is claimed. Independent validation and customer workflow evidence would be needed to support those claims.

## Agent-governance builder

**10. What does a signed receipt prove?**

It authenticates the integrity of its bounded recorded evidence and can be replayed by a separate checker. It does not prove correctness for all inputs or establish the signer’s real-world identity.

**11. What happens when evidence is missing or a tool is outside policy?**

The verifier can abstain when it lacks sufficient evidence, and the deny-by-default policy refuses unsupported actions. Configured conditions can produce `HUMAN_REVIEW`; a bounded pass is never a universal-safety claim.

**12. How is enforcement made mandatory for an autonomous agent?**

The repository includes a local gate and MCP interface, but enforcement outside that integrated path needs deployment-level mandatory checks and protected credentials or branch controls. This demo does not claim to prevent an agent from bypassing an unintegrated verifier.

**13. What does the governance comparison establish?**

On the authored paired fixtures, false approvals were 5/25 for both the standard fixed-test and bounded-probe baselines, and 0/25 for the policy-gated run. The two baselines tie on this measure. Each false-block count was also 0/25. The Wilson 95% intervals are [0.0886, 0.3913] for both baselines and [0, 0.1332] for the gated result. Four assumption-break cases were all revoked by conditional approval. These intervals describe the finite fixtures only; they are not population estimates.

**14. What does the new 100,000-candidate scale number mean?**

Each candidate is one integer row, 0 through 99,999. Both SQLite and PGlite exhaustively count the rows and evaluate `n = n`. It is a narrow identity workload, not a relational dbt run. Cold-run p50 was 26.234 ms for SQLite and 2,907.170 ms for PGlite including startup on this laptop. The earlier 18.12 ms figure was only the PGlite query after startup.

**15. What business return has been measured?**

None. We have not measured customer ROI, production risk reduction, or review-time savings. The product targets review work spent reproducing silent errors and checking agent repairs; those benefits need customer measurement.


Recorded real-agent session: one Codex CLI run changed SQL, received COUNTEREXAMPLE_FOUND, removed the change, then finished VERIFIED_WITHIN_BOUNDS. See [the raw transcript](recorded-agent-session/raw-agent-run.txt) . It was one task, one repair, CLI only, with no MCP call; it is not a benchmark or safety guarantee.
