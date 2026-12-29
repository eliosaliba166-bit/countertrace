# Real agent session (recorded, not live)

This folder holds one real run of a coding agent against the Countertrace gate. It replaces the "no session" note in README.md, which describes an earlier attempt that failed because Codex could not find its own command inside a sandbox.

- Agent: OpenAI Codex CLI, model gpt-6-luna, medium reasoning, sandbox workspace-write.
- Started and finished: see `live-run/started.txt` and `live-run/finished.txt` (local time, Beirut).
- Task: `live-run/task.md`. The agent was told to add a promotional rule to `model.sql` and to run the gate (`gate.sh`, which calls the Countertrace CLI `check`) before finishing, with at most 2 repair attempts.
- Raw transcript: `raw-agent-run.txt`; local account paths were replaced with `%USERPROFILE%`. Tokens used by the agent: about 11,000.
- Outcome: the agent made the requested change, the gate returned COUNTEREXAMPLE_FOUND (at a=10000, d=2500, the rule gave a wrong price), and the agent removed the promotion; the final gate verdict was VERIFIED_WITHIN_BOUNDS. It resolved the conflict by dropping the product request, not by finding a compromise, which is a legitimate but conservative repair.
- What it shows: a real model called the gate through a shell command, read the verdict and changed its work. It does not show MCP use (the agent called the CLI), more than one repair attempt, or any customer use.
- Single run, one task, not a benchmark.
