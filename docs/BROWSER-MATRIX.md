What this page answers: What does Countertrace document about 
It gives the evidence, method, and limits for this topic.

# Browser reliability matrix

Test date: 2026-12-27. The automated run used Microsoft Edge 159.0.4402.78
in headless mode on the Windows workspace host, with Node.js v24.16.0. The
script creates a new temporary browser profile for each run.

| Viewport | Fresh load and layout | Guided example | Trace replay | Certificate verify and tamper | Bundle download |
| --- | --- | --- | --- | --- | --- |
| 1366 × 768 desktop | Pass | Pass | Pass | Pass | Pass |
| 1920 × 1080 wide | Pass | Pass | Pass | Pass | Pass |
| 375 × 812 mobile | Pass | Pass | Pass | Pass | Pass |

At both desktop and mobile sizes, the headless run repeated the guided example,
trace replay, certificate verification and tamper rejection, and a real bundle
download. It also exercised the scripted gate, differential panel, integer
division pitfall, mutation panel, and standalone Node certificate checker. It
recorded 123 same-origin requests and no browser console errors. Screenshots
from the three viewports are in `submission/images/qa-*.png`.

Firefox and Safari were not tested. This matrix covers one Edge version and
three emulated viewport sizes; it does not establish behavior on other browser
engines, devices, assistive technologies, or network conditions.
