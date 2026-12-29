What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# Performance budget

One clean headless Edge profile on this laptop, measured by `node first-click-browser-test.mjs web-deploy/site` on 2026-12-28. This is one authored local-fixture run, not a distribution.

| Measure | Result | Budget | Result |
|---|---:|---:|---|
| Initial resource transfer | 156,064 bytes | < 2,000,000 bytes | Pass |
| Page load completion proxy | 623.6 ms | < 3,000 ms | Pass |
| Largest contentful paint proxy | 620 ms | < 2,000 ms | Pass |
| First click to verdict | 374.6 ms | < 3,000 ms | Pass |

The second engine (PGlite), documentation page, and chart resources were not requested during the first-load/first-click path. PGlite is fetched and cached on first use by the service worker. Transfer uses browser `PerformanceResourceTiming.transferSize`; paint is the largest-contentful-paint entry. These laptop timings are not a field performance claim.


Wave 30: bundled Tabler Core 1.8.7 CSS is 779,459 bytes on disk and served locally. Fresh Edge transfer measurement: 156,064 bytes total, below the unchanged 2,000,000-byte budget; load completion proxy 623.6 ms, largest paint proxy 620 ms, first click to verdict 374.6 ms. CSS is compressed by the browser transport. No CSS stripping or budget increase was needed. One local fixture run only; not a field performance claim.
