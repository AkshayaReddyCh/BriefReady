# Stage 3C classification reliability · 1 January 2027

## Incident

The frontend clone's docs/stage3b/README.md identifies response 2.json, the third of five browser submissions. The input was “I want online ordering but customers must not be able to order through the website.”

[Before and after JSON](comparison.json) contains selected fields from the saved response and the first corrected live response. The source offsets are zero-based Unicode code points with exclusive ends.

| Span | Exact text | Before | After |
|---|---|---|---|
| [0,22) | I want online ordering | Confirmed | Contradictory |
| [27,82) | customers must not be able to order through the website | absent from ordering | Contradictory |

## Trace

1. Gemini supplied a free-text interpretation acknowledging both instructions. The saved API output contains no raw provider claims. Its empty warnings list gives no indication of a rejected duplicate. It cannot establish whether Gemini omitted a claim or used another classification.
2. Normalization mapped aliases such as online_ordering to ordering. The service accepted the first verified claim per key and rejected subsequent duplicates without comparing them. A positive fragment could pass verbatim verification because “but” separates polarity contexts. Verification did not check coverage of the remaining clauses.
3. Deterministic discovery recognized “online ordering”. Its order expression covered “place orders” and “order cakes online” in earlier tests but missed “order through the website”. The second clause contained a product reference, so no independent detail was produced. The project anchor treated website as a channel reference and retained the website. This local miss is reproducible independently of the unavailable Gemini trace.
4. The old merge prioritized local exclusions and conflicts, then filled gaps from positive anchors. Neither path recovered the absent opposition. A single Confirmed ordering finding drove dependencies, counts and scope. The serializer copied the model interpretation independently, so it could disagree with the brief and findings.
5. Four blockers gave a blocker score of 20. With zero structured contradictions, readiness rounded from 0.45 × 14 + 0.35 × 80 + 0.20 × 20 = 38.3 to 38. The conditional 35 confidence and 30 readiness ceilings never activated. Development readiness was already false.
6. The corrected service verifies local and provider statements before grouping, retains complete independent clauses, compares scope and values, then resolves revisions and conflicts before discovery. Explicit evidence survives profile filtering. The resolution feeds the brief, questions, facts, exclusions and metrics. During development an overlapping model quote could displace local evidence and profile filtering removed the resulting clarification. Local spans now take precedence over overlapping model wording.
7. The final ordering question asks “Should customers be able to place orders through the website?” It is required and essential. No ordering alternative appears in agreed deliverables. The website remains the sole deliverable. Completeness 9, confidence 35 and four blockers yield 20.3 rounded to 20. The same caps remain in force.

## Verification

The original backend suite passed 28 tests before editing. The final suite passed 73 tests including 45 new cases in backend/tests/test_resolution.py. Run the project interpreter with -m pytest -q from backend. The tests cover rules, partial and invalid extractions, alias collisions, novel provider keys, revisions, exclusions, condition and scope differences, numeric constraints and multilingual evidence. Existing tests cover response compatibility, discovery, tiers and metric details. An additional model fixture checks exploratory separation.

The manual backend/verify_stage3c.py runner posts through FastAPI TestClient to /api/v1/analysis?mode=gemini with fresh provider calls to gemini-3.5-flash-lite. It checks HTTP 200, no-store, evidence, question priority, scope and metrics. These are API runs without a new browser session. The final five responses follow.

| Request | Findings | Questions | Conflicts | Confidence | Readiness | Backend ms |
|---|---:|---:|---:|---:|---:|---:|
| [Original 1](live-0.json) | 15 | 14 | 1 | 35 | 20 | 3446 |
| [Original 2](live-1.json) | 15 | 14 | 1 | 35 | 20 | 2258 |
| [Original 3](live-2.json) | 15 | 14 | 1 | 35 | 20 | 2179 |
| [Telugu](live-3.json) | 14 | 14 | 1 | 0 | 4 | 1780 |
| [English and Telugu](live-4.json) | 14 | 14 | 1 | 0 | 4 | 3478 |

## Limits

The original is treated as one online channel unless another is specified. Scoped differences may ask for clarification instead of generating separate role or channel records. Revision history uses ordered evidence and an explanation. Repeated identical quotes may map to their first valid occurrence. Local vocabulary, date formats, numeric bounds and correction markers are finite. Complex schedules, currency conversion, implicit references, novel synonyms, multi-part conditions and languages beyond the tested examples still depend on extraction quality. Exact spans verify text and location but cannot prove semantic equivalence. Future checks should expand real scoped and multilingual examples and compare provider claims with final decisions using opt-in fictional fixtures.
