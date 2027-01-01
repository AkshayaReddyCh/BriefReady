"""Reconcile exact structured answers against extraction without treating free text as acceptance."""

from app.intelligence.workflow import build_workflow_steps
from app.schemas.analysis import Finding, Span
from app.services.analysis import _compute_metrics


def reconcile(result, sources, old):
    # Keep unresolved and excluded evidence on model omissions. Offsets point into the unchanged prefix.
    findings = {f.id: f for f in result.requirements}
    questions = {q.id: q for q in result.questions}
    if old:
        from app.schemas.analysis import Question

        for prev in old["requirements"]:
            if prev["id"] not in findings and prev["status"] in (
                "Excluded",
                "Contradictory",
                "Ambiguous",
                "Missing",
                "Requires client clarification",
            ):
                findings[prev["id"]] = Finding.model_validate(prev)
        for q in old["questions"]:
            f = findings.get(q["requirement"])
            if f and f.status not in ("Confirmed", "Excluded"):
                questions.setdefault(q["id"], Question.model_validate(q))
    answered = {}
    for entry in sources:
        if entry["kind"] != "answer" or not entry.get("selection"):
            continue
        key = entry["requirement"]
        f = findings.get(key)
        if (
            not f
            or f.status in ("Contradictory", "Excluded")
            or any(s.start_offset >= entry["end"] for s in f.evidence)
        ):
            continue
        value = entry["selection"]
        if value == ["No"] and key != "r_ordering":
            # A negative answer to edited wording does not necessarily exclude a feature.
            continue
        start = entry["answer_start"]
        quote = result.source[start : entry["end"]]
        if not quote.strip() or start < 0 or entry["end"] > len(result.source):
            continue
        span = Span(start_offset=start, end_offset=entry["end"], quote=quote)
        if span not in f.evidence:
            f.evidence.append(span)
        excluded = value == ["No"]
        f.status = f.classification = "Excluded" if excluded else "Confirmed"
        f.discovery_category = "explicit_exclusion" if excluded else "confirmed_fact"
        f.fact_type = "exclusion" if excluded else "explicit_fact"
        f.blocking = False
        f.interpretation = entry["label"] + " — " + quote
        f.reason = f.explanation = "Client selected this answer in the published questionnaire."
        f.suggestion = f.suggested_clarification = ""
        answered[entry["question"]] = value
    if answered.get("q_ordering") == ["No"]:
        for key in ("r_fulfilment", "r_payment", "r_cancellation"):
            if key in findings and not findings[key].evidence:
                del findings[key]
    result.requirements = list(findings.values())
    pending = []
    seen = set()
    for q in questions.values():
        f = findings.get(q.requirement)
        if f and f.status in ("Confirmed", "Excluded"):
            continue
        if q.when:
            if q.when.id in answered:
                if q.when.value not in answered[q.when.id]:
                    continue
                q = q.model_copy(update={"when": None})
            elif q.when.id not in seen:
                continue
        pending.append(q)
        seen.add(q.id)
    result.questions = pending
    result.metrics = _compute_metrics(result.requirements, pending)
    result.clarity = result.metrics.clarity
    result.workflow_steps = build_workflow_steps(result.requirements, pending)
    result.explicit_facts = [
        f"{f.title}: {f.interpretation}" for f in findings.values() if f.status == "Confirmed"
    ]
    result.exclusions = [
        f"{f.title}: {f.interpretation}" for f in findings.values() if f.status == "Excluded"
    ]
    result.unresolved_decisions = [
        f"[{f.status}] {f.title}: {f.interpretation}"
        for f in findings.values()
        if f.status not in ("Confirmed", "Excluded", "Optional")
        and f.discovery_category != "optional_recommendation"
    ]
    result.brief = "\n".join(f"{f.status} · {f.title} — {f.interpretation}" for f in findings.values())
    return result
