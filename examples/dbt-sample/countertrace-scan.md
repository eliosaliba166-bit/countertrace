# Countertrace scan

Files scanned: 2. Explicit contracts only; inferred behavior is marked for review.

| Model | Verdict | Reason |
|---|---|---|
| models/revenue.sql | COUNTEREXAMPLE_FOUND | Observed result rows differ from the declared reference query. |
| old.sql | ABSTAINED | inferred, review: no explicit countertrace contract; automatic expected behavior is not inferred |
