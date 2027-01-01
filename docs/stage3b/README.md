# Live Gemini verification · 1 January 2027

Chromium submitted five fictional requests from http://localhost:5173/ to http://127.0.0.1:8000/api/v1/analysis?mode=gemini. All returned HTTP 200 and Gemini mode. The linked JSON records are the original responses. The final screenshots replay those same responses at 1366 px and at 390 px for Telugu. No horizontal page overflow was measured. The first five metric columns are backend percentages. [Expanded metric explanations](0-metrics.png).

| Request | Clarity | Completeness | Question coverage | Scope confidence | Readiness | Blockers | Clarifications | Questions | Deliverables | Screens |
|---|---|---|---|---|---|---|---|---|---|---|
| [Simple bakery website](0.json) | 5 | 7 | 100 | 65 | 30 | 4 | 6 | 20 | 1 | [overview](0-overview.png) · [requirements](0-requirements.png) · [questions](0-questions.png) · [brief](0-brief.png) |
| [Cake catalogue without ordering or payments](1.json) | 19 | 24 | 100 | 85 | 49 | 3 | 7 | 17 | 2 | [overview](1-overview.png) · [requirements](1-requirements.png) · [questions](1-questions.png) · [brief](1-brief.png) |
| [Conflicting online ordering instructions](2.json) | 11 | 14 | 100 | 80 | 38 | 4 | 4 | 16 | 1 | [overview](2-overview.png) · [requirements](2-requirements.png) · [questions](2-questions.png) · [brief](2-brief.png) |
| [Telugu bakery website without orders](3.json) | 11 | 13 | 100 | 85 | 44 | 3 | 7 | 17 | 1 | [overview](3-overview.png) · [requirements](3-requirements.png) · [questions](3-questions.png) · [brief](3-brief.png) |
| [Modern hospital booking application](4.json) | 10 | 11 | 100 | 60 | 26 | 5 | 8 | 19 | 1 | [overview](4-overview.png) · [requirements](4-requirements.png) · [questions](4-questions.png) · [brief](4-brief.png) |

The first request identified “simple” as ambiguous. The second excluded ordering and payments. The third summary recognized the contradiction but the structured findings reported zero contradictions and confirmed online ordering from the first phrase alone. Review this before relying on the scope. The Telugu response excluded online ordering and warned of a rejected duplicate or unverified finding. The hospital request flagged “modern” as ambiguous and left scheduling rules and data protection unresolved.

All returned evidence quotes matched Unicode code-point slices. Brief text and checklist labels matched the API. Automated mocks separately exercised overlapping and conflicting evidence, cancellation, offline behavior, timeout, invalid mode and service errors. A mock verifies two conflicting spans across emoji, Hindi and Telugu. No real Hindi request was submitted.
