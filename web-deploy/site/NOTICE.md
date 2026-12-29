# Countertrace browser build

The application runs a bounded numeric expression grammar and SQLite in a
Web Worker. Input stays in the worker. Static files are requested from the
site origin. Resource timing is partial evidence and cannot prove all network
activity in a visitor's browser.

The bundled sql.js 1.13.0 runtime is MIT licensed. See
vendor/sqljs/LICENSE and BROWSER-ASSETS.json for provenance and hashes.
Compiled assets were obtained from the public mirror recorded in that file.
The upstream project is https://github.com/sql-js/sql.js.

The source-case explorer contains original minimal fixtures based on merged
Fivetran dbt-stripe PRs 171, 164 and 174. It does not run full dbt models or
use production records. The upstream repository is Apache-2.0 licensed.
See vendor/fivetran/LICENSE and the links in the explorer.

No analytics, remote inference or automatic external API calls are included.
The optional source links navigate to GitHub only when selected.

Tabler Core 1.8.7 is included under MIT. See endor/tabler/LICENSE. Its stylesheet is served locally; the build uses the system font stack and no Tabler JavaScript.
