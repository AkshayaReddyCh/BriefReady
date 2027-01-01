"""Resolve verified statements in source order before discovery expands dependencies."""
from collections import defaultdict
from itertools import combinations
import re

from app.intelligence.discovery import DIMS, _extract_day_of_month, decision, has
from app.intelligence.verification.evidence import NEGATIVE, verify
from app.schemas.analysis import Claim, Span


# Compare explicit qualifiers. An unqualified request can conflict with a
# more specific restatement (e.g. online ordering / through the website).
SCOPES = (
    (r"admins?|staff|employees?", r"customers?|clients?|buyers?", r"guests?", r"members?", r"vendors?"),
    (r"phase (?:1|one)|mvp|first release|initially", r"phase (?:2|two)|later|second release"),
    (r"web ?site|site|web", r"(?:mobile )?app", r"phone|telephone", r"in.store|offline", r"whatsapp"),
    (r"cash", r"online|electronically", r"card"),
    (r"cakes?", r"cookies?", r"bread", r"books?", r"flowers?"),
    (r"pickup|collection", r"shipping|delivery"),
    (r"monthly|per month", r"annual|yearly|per year", r"one.time"),
    (r"design", r"marketing", r"hosting"),
    (r"users?", r"employees?", r"customers?", r"students?"),
    (r"android", r"ios"),
    (r"email", r"sms", r"push"),
    (r"login", r"permissions?", r"roles?"),
    (r"design", r"development", r"launch"),

)
REVISION = r"changed (?:my|our) mind|correction\b|instead\b|final decision|scratch that|replace (?:that|the previous)|no longer|మనసు మార్చ|నిర్ణయం మార్చ"


def separate(a: str, b: str) -> bool:
    for patterns in SCOPES:
        left, right = ({i for i, p in enumerate(patterns) if has(rf"\b(?:{p})\b", s)} for s in (a, b))
        if left and right and left.isdisjoint(right):
            return True
    for pattern in (r"\b(?:product|project|phase|version) (\w+)", r"\b(?:if|when|unless|except|provided that|only for)\b.*"):
        if re.findall(pattern, a.lower()) != re.findall(pattern, b.lower()):
            return True
    return False


def value(key: str, text: str):
    text = text.lower().replace(",", "")
    if key == "deadline":
        date = _extract_day_of_month(text)
        if date:
            return date, re.findall(r"\b20\d\d\b", text)
        match = re.search(r"\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|tomorrow|next week|\d{4}-\d\d-\d\d", text)
        return match and match.group()
    if key in {"budget", "scale", "pages"}:
        pattern = {
            "budget": r"(?:[$₹£€]|usd|inr|budget(?: is| of|:)?|rs\.?)\s*(\d+(?:\.\d+)?)\s*(k|m|lakh)?\b",
            "pages": r"(\d+)[- ]pages?",
            "scale": r"(\d+)\s+(?:employees?|users?|staff|doctors?|patients?|customers?|students?|concurrent)",
        }[key]
        match = re.search(pattern, text)
        if match:
            unit = match.group(2) if key == "budget" else None
            return float(match.group(1)) * {None: 1, "k": 1000, "m": 1000000, "lakh": 100000}[unit]


def incompatible(key: str, a: Span, b: Span, opposite: bool) -> bool:
    x, y = a.quote, b.quote
    if not opposite and key not in {"deadline", "budget", "scale", "pages", "content"}:
        return False
    if key == "deadline" and has(r"development cannot finish until", y) and has(r"launch.*before", x):
        dates = [_extract_day_of_month(s) for s in (x, y)]
        if all(dates) and dates[0][0] == dates[1][0]:
            return dates[0][1] <= dates[1][1]
    if a.end_offset > b.start_offset or separate(x, y):
        return False
    if key in {"deadline", "budget", "scale", "pages"}:
        first, second = value(key, x), value(key, y)
        if first is None or second is None:
            return False
        if key != "deadline":
            def bounds(s, n):
                if has(r"at least|minimum|more than", s):
                    return n, float("inf")
                if has(r"at most|maximum|up to|under|cap", s):
                    return 0, n
                return n, n
            low, high = bounds(x, first)
            lo, hi = bounds(y, second)
            return low > hi or lo > high
        if isinstance(first, tuple) and isinstance(second, tuple):
            if first[0] == second[0]:
                return bool(first[1] and second[1] and first[1] != second[1])
        return first != second
    if key == "content" and has(r"^(we|i|client)\b", x) != has(r"^(we|i|client)\b", y):
        return True
    return opposite


def resolve(source: str, candidates: list[Claim]) -> tuple[dict[str, Claim], dict[str, list[Span]]]:
    grouped = defaultdict(list)
    for claim in candidates:
        spans = verify(source, claim)
        if spans:
            for span in spans:
                grouped[claim.key].append((span, claim))

    results, histories = {}, {}
    for key, rows in grouped.items():
        # Local clauses arrive first. A model quote can encompass both
        # clauses or include extra punctuation. Keep independent local spans.
        independent = []
        for span, claim in rows:
            if any(s.start_offset < span.end_offset and span.start_offset < s.end_offset
                   and c.status in {"Confirmed", "Excluded"} for s, c in independent):
                continue
            independent.append((span, claim))
        rows = sorted(independent, key=lambda row: row[0].start_offset)
        # Prefer complete verified clauses to fragments of the same assertion.
        active = []
        history = []
        for span, claim in rows:
            if claim.status not in {"Confirmed", "Excluded", "Contradictory"}:
                continue
            if active and span.end_offset <= active[-1][0].end_offset:
                continue
            if active and has(REVISION, source[active[-1][0].end_offset:span.end_offset]):
                history.extend(s for s, _ in active)
                active.clear()
            active.append((span, claim))
        if not active:
            results[key] = rows[0][1]
            continue
        if history:
            histories[key] = history

        conflict = None
        for (a, ca), (b, cb) in combinations(active, 2):
            model_pair = ca is cb and ca.status == "Contradictory"
            if incompatible(key, a, b, {ca.status, cb.status} == {"Confirmed", "Excluded"}) or (
                model_pair and a.end_offset <= b.start_offset and not separate(a.quote, b.quote)
                and bool(NEGATIVE.search(a.quote)) != bool(NEGATIVE.search(b.quote))
                and key not in {"budget", "scale", "deadline", "pages"}
            ):
                conflict = a, b
                break

        spans = [s for s, _ in active]
        base = active[-1][1]
        title = DIMS.get(key, {}).get("title", base.title)
        if conflict:
            a, b = conflict
            message = f'The instructions disagree about {title}: “{a.quote[:210]}” and “{b.quote[:210]}”.'
            question = f"Which instruction should we follow for {title}?"
            if key == "ordering" and has(r"\b(?:website|site|web)\b", source):
                question = "Should customers be able to place orders through the website?"
            result = decision(key, "Contradictory", [s.quote for s in spans], title=title, meaning=message, ask=question)
            if has(r"[\u0c00-\u0c7f]", source):
                result.telugu = "ఈ రెండు సూచనల్లో దేనిని పాటించాలి?"
            result.explanation = message
            result.kind, result.options = "text", []
        elif len({c.status for _, c in active}) > 1 or base.status == "Contradictory":
            result = decision(key, "Requires client clarification", [s.quote for s in spans], title=title,
                              meaning="Confirm how these instructions apply in each context.")
        else:
            result = base.model_copy(update={"quotes": [s.quote for s in spans]})
            if len(spans) > 1 or history:
                result.interpretation = " / ".join(s.quote for s in spans)[:600]
        if history:
            result.explanation = "The client revised the earlier decision. " + result.explanation
        results[key] = result
    return results, histories
