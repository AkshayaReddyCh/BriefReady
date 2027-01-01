"""Exact Unicode source mapping and conservative polarity checks."""
import re

from app.schemas.analysis import Claim, Span

NEGATIVE = re.compile(
    r"\b(?:no|not|never|disable|forbid|forbidden|prohibited|banned|disabled|disallow(?:ed)?|ban|reject(?:ed)?|vaddu|exclude[ds]?|without|avoid|don't|do not|doesn't|won't|can't|cannot|mustn't|skip|omit|drop|nahi|nahin|mat|should not|cannot)\b"
    r"|नहीं|नाही|नको|ಬೇಡ|ಇಲ್ಲ|ಬಾರದು|\b(?:bekagilla|beda|nako|vaddu)\b|मत|बिना|వద్దు|కూడదు|నిషేధం|అక్కర్లేదు|లేదు|కాదు|లేకుండా",
    re.I,
)
UNCERTAIN = re.compile(
    r"\b(?:proposed|suggested|recommended|maybe|might|possibly|perhaps|optional|considering|probably|not sure|unsure|tbd|if possible|shayad|ho sakta)\b"
    r"|शायद|कदाचित|ಬಹುಶಃ|కావచ్చు|ఏమో|చూద్దాం",
    re.I,
)
TRAILING_NEGATIVE = re.compile(
    r"^(?:\s+\S+){0,3}\s*(?:వద్దు|కూడదు|నిషేధం|అక్కర్లేదు|లేదు|కాదు|nahi\b|nahin\b|नहीं|नाही|नको|ಬೇಡ|ಇಲ್ಲ|ಬಾರದು|\b(?:bekagilla|beda|nako|vaddu)\b|not required|not needed|not allowed)",
    re.I,
)


def _clause_context(source: str, start: int, end: int) -> tuple[str, str]:
    prefix = re.split(r"[.!?;\n,]|కానీ|लेकिन|पण|ಆದರೆ|।|\b(?:but|however|whereas|yet)\b", source[:start], flags=re.I)[-1]
    suffix = re.split(r"[.!?;\n,]|కానీ|लेकिन|पण|ಆದರೆ|।|\b(?:but|however|whereas|yet)\b", source[end:], flags=re.I)[0]
    return prefix, suffix


PREPOSITION_REF = re.compile(r"\b(?:through|via|on|in|for|from|using)\s+(?:the\s+|a\s+|an\s+|this\s+|our\s+)?$", re.I)


def _is_polarity_consistent(status: str, quote: str, prefix: str, suffix: str) -> bool:
    if status == "Confirmed":
        # A quote preceded by a preposition ("through the website") is a target reference,
        # not negated by an earlier verb negation ("should not place orders through the").
        if PREPOSITION_REF.search(prefix) and not NEGATIVE.search(quote):
            return not TRAILING_NEGATIVE.search(suffix)
        if NEGATIVE.search(prefix + quote) or UNCERTAIN.search(prefix + quote):
            return False
        if TRAILING_NEGATIVE.search(suffix):
            return False
    elif status == "Excluded":
        if not (NEGATIVE.search(prefix + quote) or TRAILING_NEGATIVE.search(suffix) or NEGATIVE.search(suffix)):
            return False
    return True


def verify(source: str, claim: Claim) -> list[Span] | None:
    """Resolve verbatim quotes to Unicode code-point spans with polarity checks.

    - Missing claims must have zero quotes.
    - Confirmed, Excluded, Ambiguous, Optional, and Requires client clarification
      require verbatim quotes.
    - Repeated valid source phrases are resolved to polarity-consistent occurrences
      rather than rejected outright.
    - Contradictory claims require at least two non-overlapping spans.
    """
    if claim.status == "Missing":
        return [] if not claim.quotes else None

    spans: list[Span] = []
    used_ranges: list[tuple[int, int]] = []

    for quote in dict.fromkeys(claim.quotes):
        if not quote.strip():
            return None
        matches = [m.start() for m in re.finditer(re.escape(quote), source)]
        if not matches:
            return None

        chosen: tuple[int, int] | None = None
        for start in matches:
            end = start + len(quote)
            if (start, end) in used_ranges:
                continue
            prefix, suffix = _clause_context(source, start, end)
            if _is_polarity_consistent(claim.status, quote, prefix, suffix):
                chosen = (start, end)
                break

        if chosen is None:
            return None

        used_ranges.append(chosen)
        spans.append(Span(start_offset=chosen[0], end_offset=chosen[1], quote=quote))

    if not spans:
        return None

    if claim.status == "Contradictory":
        if not any(a.end_offset <= b.start_offset for a in spans for b in spans):
            return None

    return sorted(spans, key=lambda s: s.start_offset)
