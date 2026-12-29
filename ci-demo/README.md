# Countertrace CI demo kit

This tiny dbt-style project uses a declared local fixture. The `main` model deduplicates customer keys before a revenue join. The `bad-change` branch joins duplicate customer rows and doubles the result. The `fixed-change` branch restores the declared behavior. The workflow calls the Countertrace composite action; replace `OWNER/Countertrace@main` in the workflow with the repository and ref where the owner publishes this action.

## Build the local branches

Run:

```bash
DEMO_DIR="$(bash ci-demo/make-demo-branches.sh)"
```

The command prints a path to a temporary clone containing `main`, `bad-change`, and `fixed-change`. For local replay, from the Countertrace root run:

```bash
node countertrace-cli.mjs scan "$DEMO_DIR" --all
```

That scans the branch currently checked out in the temp repository. `bad-change` exits 1 with `COUNTEREXAMPLE_FOUND`; `main` and `fixed-change` exit 0 with `VERIFIED_WITHIN_BOUNDS`.

## Owner publication steps

1. Create an empty GitHub repository for the demo, then add it as `origin` to the printed temporary repository and push all three branches:

   ```bash
   git -C "$DEMO_DIR" remote add origin git@github.com:OWNER/countertrace-ci-demo.git && git -C "$DEMO_DIR" push -u origin main bad-change fixed-change
   ```

2. Open both pull requests:

   ```bash
   for branch in bad-change fixed-change; do gh pr create --repo OWNER/countertrace-ci-demo --base main --head "$branch" --title "Countertrace demo: $branch" --body "Local demo branch; expected Countertrace result is documented in ci-demo/README.md."; done
   ```

Then make **Countertrace contract** a required check in the repository’s branch protection or ruleset for `main`. Expected run: `bad-change` is blocked with a join fan-out counterexample; `fixed-change` passes its declared fixture. The `main` baseline passes. No GitHub run has happened until the owner performs the push and opens these pull requests. The GitHub workflow uses the repository’s published composite action, so the owner must set the correct action repository/ref before pushing.
