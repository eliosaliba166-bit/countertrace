What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# Public failure class reconstructions

Eight bounded replays are recorded in [`U4-INCIDENT-RESULTS.json`](../U4-INCIDENT-RESULTS.json). Each is a reconstruction of a public failure class, not the original code, data, or incident. Six run through both SQLite and PostgreSQL fixture paths; the currency-rounding and timezone cases are PostgreSQL-only reconstructions. All eight produced a difference on their authored inputs. This does not measure how often these failures happen or establish detection across real projects.

| Failure class | What the fixture shows | Source |
|---|---|---|
| Integer division | 199 cents becomes 1 when integer division is used, versus 1.99 after a decimal operand. | [SQLite expression rules](https://www.sqlite.org/lang_expr.html), [SQLite affinity](https://www.sqlite.org/datatype3.html) |
| Currency rounding | PostgreSQL rounds a half value differently for exact `numeric` and floating point. | [PostgreSQL numeric types](https://www.postgresql.org/docs/current/datatype-numeric.html) |
| Join fan-out | Two matching customer keys double a 100-cent revenue total to 200 cents. | [PostgreSQL table expressions](https://www.postgresql.org/docs/current/queries-table-expressions.html) |
| NULL comparison and CASE | A NULL status is filtered out by `<>` until the intended NULL case is explicit. | [PostgreSQL comparison operators](https://www.postgresql.org/docs/current/functions-comparison.html), [SQLite expression rules](https://www.sqlite.org/lang_expr.html) |
| Timezone boundary | The same instant belongs to March 8 in New York but March 9 in UTC. | [PostgreSQL date/time types](https://www.postgresql.org/docs/current/datatype-datetime.html) |
| Count versus count-distinct | Three line rows represent two payment IDs. | [PostgreSQL aggregate functions](https://www.postgresql.org/docs/current/functions-aggregate.html) |
| Window frame | Equal-day peers both receive the RANGE total; explicit ROWS advances the cumulative value row by row. | [PostgreSQL SELECT and window frames](https://www.postgresql.org/docs/current/sql-select.html) |
| Case-sensitive matching | Case-different addresses do not join until the fixture explicitly normalizes them. | [PostgreSQL collation support](https://www.postgresql.org/docs/current/collation.html) |

The replay runner is `node incident-replays.mjs`. It uses tiny authored tables and reports all outputs, engine names, SQL pairs, abstentions, and unsupported counts in the result file. PostgreSQL documentation URLs were checked against the official documentation; SQLite expression and datatype links were checked against the official SQLite docs. These references support the SQL behavior described, not claims about a specific customer's incident.
