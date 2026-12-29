What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# Countertrace certificate threat model

A certificate records a contract, one expression and its SHA-256, the exact
probe inputs and SQLite results, a probe budget, declared integer bounds, a
verdict, and a plain statement of uncovered behavior. The independent checker
re-parses the restricted expression grammar, recomputes the expression hash,
re-runs each recorded input using Node's built-in SQLite, and checks that the
verdict agrees with the recorded observations.

A valid certificate means only that those recorded inputs produced those
recorded results under this checker and its SQLite semantics. It does not prove
the transformation correct between probes, outside the declared bounds, under
another SQL engine, for different data types or NULL behavior, or for future
versions of the code. The file is unsigned. A hash detects accidental or
uncoordinated changes; it does not authenticate who created the certificate.
The restricted expression parser also excludes general SQL, joins, tables and
database state. A maliciously crafted certificate can consume local resources
within the expression and probe limits; do not treat the checker as a remote
service or a sandbox for arbitrary SQL.
