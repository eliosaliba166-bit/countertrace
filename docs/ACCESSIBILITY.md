What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# Accessibility and quality audit

`browser/accessibility-audit.mjs` uses Node built-ins and the installed Edge browser; it adds no package dependencies. It measured all eight static HTML pages in dark and light color schemes.

| Check | Measured | Result |
|---|---:|---|
| Computed text and control contrast samples | 1,566 across 16 page/theme runs | 0 below AA text or 3:1 control boundary contrast |
| Landmark, heading order, and control naming | 8 pages, 102 controls | 0 failures |
| Horizontal overflow | 40 checks across 320, 375, 768, 1366, and 1920 px | 0 failures |
| Keyboard focus traversal | 8 pages, 217 focus stops | 0 missing or invisible focus indicators |
| Reduced-motion checks | 8 pages | 0 failures |
| Mobile tap targets | 218 controls and links | 0 below 44 × 44 px |
| **Total failures** | | **0** |

The audit calculates contrast from computed colors, checks headings and landmarks, confirms accessible names for controls, traverses focus with simulated Tab key events, verifies reduced-motion styles, and checks root horizontal scroll width at each viewport. Interactive table scrolling is contained within its panel.

Reproduce with `node browser/accessibility-audit.mjs`; the automated assertion is `node --test browser/accessibility-audit-test.mjs`. Full measurements are in [`ACCESSIBILITY-RESULTS.json`](../ACCESSIBILITY-RESULTS.json), also bundled with the [static site evidence](../browser/evidence/ACCESSIBILITY-RESULTS.json).
