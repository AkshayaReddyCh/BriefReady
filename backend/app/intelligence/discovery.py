"""Versioned, evidence-driven contextual discovery and dependency rules."""
import json
from hashlib import sha256
import re
from pathlib import Path

from app.intelligence.verification.evidence import NEGATIVE, UNCERTAIN
from app.schemas.analysis import Claim, DiscoveryCategory, FactType, Status

BOOK = json.loads((Path(__file__).parents[1] / "knowledge_base/domains/discovery.v2.json").read_text("utf-8"))
DIMS: dict[str, dict] = BOOK["dimensions"]
PROFILES: dict[str, dict] = BOOK["domain_profiles"]
ALIASES: dict[str, str] = BOOK["aliases"]
BLOCKING: set[str] = set(BOOK["blocking"])

ORDER = (
    r"\b(?:online orders?|order(?:ing)? online|online ordering|place orders?|order\s+\w+\s+online|"
    r"ordering|placing orders?|buy online|purchase online|orders? (?:through|via|on|from|using) (?:the |our |this )?(?:web ?site|site|app|portal)|"
    r"(?:submit|make|accept|take|receive) (?:an |any )?orders?|place an order|"
    r"e-commerce|ecommerce|online shop|online store)\b|ఆర్డర్|ఆర్డర|ऑर्डर|ಆರ್ಡರ್|ಆರ್ಡರ"
)
PAY = r"\b(?:payments?|payment functionality|pay (?:online|in cash|by card)|cash payments?|online pay|online payments?|deposit)\b|చెల్లింపు|పేమెంట్|पेमेंट|भुगतान|पैसे भरणे|ಪಾವತಿ|ಪೇಮೆಂಟ್"
INFO = r"\b(?:informational(?: only)?|brochure[- ]only|information only|static brochure)\b"
COMMERCE = {"cart", "checkout", "shipping", "delivery", "pickup", "fulfilment", "fulfillment", "cancellation"}
PRODUCT = (
    r"\b(?:website|web site|site|mobile app|application|app|dashboard|portal|platform|prototype|plugin|tool)\b"
    r"|వెబ్‌సైట్|యాప్|वेबसाइट|वेबसाईट|ವೆಬ್‌ಸೈಟ್|ವೆಬ್ಸೈಟ್|వెబ్ సైట్|ऐप"
)
NON_SOFTWARE = r"\b(?:logo|brand identity|branding package|brochure|flyer|poster|packaging|print design|menu card|business card)\b"
PREP_BEFORE_PRODUCT = re.compile(
    r"\b(?:through|via|on|in|for|from|using)\s+(?:the\s+|a\s+|an\s+|this\s+|our\s+)?$",
    re.I,
)
DIRECT_NEG_BEFORE_PRODUCT = re.compile(
    r"\b(?:no|not|without|never|don't\s+(?:want|need|build)|do\s+not\s+(?:want|need|build))\s+(?:a\s+|an\s+|any\s+|the\s+)?$",
    re.I,
)
MONTHS = r"(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)"
DEADLINE_RE = (
    rf"\b(?:launch|deliver|deadline|ready by|go live|finish|complete|by|before|until)\b.{{0,36}}"
    rf"(?:\d|{MONTHS}|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|next week)"
)
BUDGET_RE = r"(?:[$₹€£]\s*[\d,]+|\b(?:budget|INR|USD|Rs\.?)\b.{0,15}\d)"
SCALE_RE = r"\b\d+\s+(?:employees?|users?|staff|doctors?|patients?|customers?|students?|concurrent)\b"

AMBIGUOUS_PATTERNS: list[tuple[str, str]] = [
    ("simplicity", r"\b(simple|basic|easy)\b|సింపుల్"),
    ("ambiguity_affordable", r"\b(affordable|cheap|low[- ]cost|budget[- ]friendly)\b"),
    ("ambiguity_modern", r"\b(modern|sleek|trendy)\b"),
    ("ambiguity_fast", r"\b(fast|quick|speedy)\b"),
    ("ambiguity_reference", r"\blike\s+(?:swiggy|zomato|uber|amazon|airbnb|flipkart|ola)\b"),
    ("ambiguity_quality", r"\b(clean|professional|user[- ]friendly|asap)\b"),
]


def has(pattern: str, text: str) -> bool:
    return bool(re.search(pattern, text, re.I))


def canonical_key(key: str) -> str:
    cleaned = re.sub(r"[^a-z0-9_]+", "_", key.strip().lower()).strip("_")
    if re.fullmatch(r"(?:customer_|website_|web_|online_)?(?:order_placement|place_orders|ordering|orders|order_processing|order_functionality|ordering_capability)", cleaned):
        return "ordering"
    return ALIASES.get(cleaned, cleaned)


def detect_domain_profile(source: str, domain: str, llm_profile: str = "") -> str:
    if has(NON_SOFTWARE, source) and not has(PRODUCT, source):
        return "non_software_design"
    if has(r"\bbakery\b|బేకరీ|बेकरी|ಬೇಕರಿ|\bcakes?\b|\bpastr(?:y|ies)\b", source) and (
        domain == "website" or has(r"\b(?:website|web site|site)\b|వెబ్‌సైట్|वेबसाइट|वेबसाईट|ವೆಬ್‌ಸೈಟ್|ವೆಬ್ಸೈಟ್|వెబ్ సైట్", source)
    ):
        return "bakery_website"
    if has(r"\bportfolio\b|\bshowcase\b", source) and (
        domain == "website" or has(r"\b(?:website|web site|site)\b|వెబ్‌సైట్|वेबसाइट|वेबसाईट|ವೆಬ್‌ಸೈಟ್|ವೆಬ್ಸೈಟ್|వెబ్ సైట్", source)
    ):
        return "portfolio_website"
    if has(r"\b(?:hospital|clinic|doctor|patient|medical)\b|ಆಸ್ಪತ್ರೆ|अस्पताल|रुग्णालय|ఆసుపత్రి", source):
        return "healthcare_booking"
    if has(r"\b(?:food delivery|swiggy|zomato|restaurant delivery|delivery app)\b", source):
        return "food_delivery_marketplace"
    if has(r"\b(?:employees?|attendance|leave management|hr|payroll)\b|ಹಾಜರಾತಿ|उपस्थिति|हजेरी|హాజరు", source):
        return "hr_enterprise"
    if has(r"\b(?:booking|appointment|reservation)\b", source) and (
        domain == "website" or has(r"\b(?:website|web site|site)\b|వెబ్‌సైట్|वेबसाइट|वेबसाईट|ವೆಬ್‌ಸೈಟ್|ವೆಬ್ಸೈಟ್|వెబ్ సైట్", source)
    ):
        return "booking_website"
    if has(r"\b(?:e-commerce|ecommerce|online store|online shop)\b", source):
        return "ecommerce_website"
    if has(r"\b(?:website|web site|site)\b|వెబ్‌సైట్|वेबसाइट|वेबसाईट|ವೆಬ್‌ಸೈಟ್|ವೆಬ್ಸೈಟ್|వెబ్ సైట్", source):
        return "website"
    if has(r"\b(?:application|mobile app|app|dashboard|portal|platform)\b|యాప్|ऐप", source):
        return "application"
    return domain if domain in {"website", "application"} else "other"


def category_for(key: str, status: Status, profile: str) -> DiscoveryCategory:
    if status == "Confirmed":
        return "confirmed_fact"
    if status == "Excluded":
        return "explicit_exclusion"
    if status == "Contradictory":
        return "contradiction"
    if status == "Optional":
        return "optional_recommendation"
    prof = PROFILES.get(profile, {})
    if key in prof.get("optional", []):
        return "optional_recommendation"
    if key in prof.get("contextual", []):
        return "contextually_relevant"
    if key in DIMS:
        return DIMS[key].get("category", "essential_unresolved")  # type: ignore[return-value]
    return "essential_unresolved"


def fact_type_for(status: Status, category: DiscoveryCategory) -> FactType:
    if status == "Confirmed":
        return "explicit_fact"
    if status == "Excluded":
        return "exclusion"
    if status == "Contradictory":
        return "conflict"
    if category == "optional_recommendation" or status == "Optional":
        return "recommendation"
    if status == "Ambiguous":
        return "interpretation"
    return "unresolved_decision"


def decision(
    key: str,
    status: Status = "Missing",
    quotes: tuple[str, ...] | list[str] = (),
    *,
    title: str = "",
    meaning: str = "",
    ask: str = "",
    deliverable: bool = False,
) -> Claim:
    key = canonical_key(key)
    if key in DIMS:
        dim = DIMS[key]
        label = dim["title"]
        question = dim["question"]
        kind = dim["kind"]
        options = list(dim["options"])
        why = dim["why_it_matters"]
        consequences = dim["consequences"]
        is_blocking_dim = key in BLOCKING or dim.get("blocking", False)
    else:
        label = key.replace("_", " ").title()
        question = ask
        kind = "text"
        options = []
        why = "Defines a concrete scope boundary for accurate estimation."
        consequences = "Leaves an unverified assumption in the specification."
        is_blocking_dim = False

    blocking = status == "Contradictory" or (
        status in ("Missing", "Ambiguous", "Requires client clarification") and is_blocking_dim
    )
    explanation_map = {
        "Missing": "Essential decision not specified in the supplied request.",
        "Ambiguous": "Contains subjective or unbounded wording that admits multiple interpretations.",
        "Contradictory": "The source gives incompatible or mutually exclusive instructions.",
        "Confirmed": "Explicitly requested or stated by the client with direct source evidence.",
        "Excluded": "Explicitly excluded or forbidden by the client.",
        "Optional": "Recommended improvement or tentative feature, not a mandatory blocker.",
        "Requires client clarification": "Contextually relevant decision that requires client confirmation.",
    }
    priority = "High" if blocking or status == "Contradictory" else ("Low" if status == "Optional" else "Normal")
    return Claim(
        key=key,
        title=title or label,
        status=status,
        interpretation=meaning or " / ".join(quotes) or f"{label} has not been specified.",
        quotes=list(quotes),
        dependencies=[],
        blocking=blocking,
        explanation=explanation_map[status],
        impact=why,
        why_it_matters=why,
        consequences=consequences,
        priority=priority,
        deliverable=deliverable,
        question=ask or question,
        kind=kind,
        options=options,
        telugu="",
        parent="",
        trigger="",
    )


def _extract_day_of_month(text: str) -> tuple[str, int] | None:
    m = re.search(rf"\b({MONTHS})\s+(\d{{1,2}})\b|\b(\d{{1,2}})\s+({MONTHS})\b", text, re.I)
    if not m:
        return None
    if m.group(1):
        return (m.group(1).lower()[:3], int(m.group(2)))
    return (m.group(4).lower()[:3], int(m.group(3)))


def _subclause_for(line: str, start: int, end: int) -> str:
    left = line[:start].rsplit(",", 1)[-1]
    right = line[end:].split(",", 1)[0]
    return left + line[start:end] + right


def _product_status(sub: str, line: str, prod_start_in_line: int) -> Status:
    before = line[:prod_start_in_line]
    # A product noun in a prepositional phrase ("through the website", "on the site")
    # refers to the target product, not an exclusion of the product itself.
    if PREP_BEFORE_PRODUCT.search(before):
        return "Confirmed"
    if DIRECT_NEG_BEFORE_PRODUCT.search(before):
        return "Excluded"
    if UNCERTAIN.search(sub):
        return "Optional"
    # Only treat trailing negative as project exclusion if no other feature noun is negated
    if NEGATIVE.search(sub) and not has(ORDER + "|" + PAY, sub):
        return "Excluded"
    return "Confirmed"


def facts(source: str, statements: list[Claim]) -> dict[str, Claim]:
    """Recognise high-confidence local anchors. Broader reasoning belongs to Gemini."""
    found: dict[str, Claim] = {}
    # Split only coordinated clauses that introduce a fresh assertion.
    boundary = (
        r"(?<!\d)\.|\.(?!\d)|[!?;\n।|]+|,\s*(?=no |and no )|"
        r"\b(?:but|however|whereas|yet)\b|కానీ|लेकिन|पण|ಆದರೆ|"
        r"\b(?:and|although)\s+(?=(?:no |never |do not |(?:customers?|users?|admins?|staff) (?:can|must|may|should)|"
        r"(?:online )?(?:payments?|ordering|orders?) (?:is|are|must|should)))"
    )
    clauses = [
        x.strip(' ,')
        for x in re.split(boundary, source, flags=re.I)
        if x.strip()
    ]
    for line in clauses:
        product = re.search(PRODUCT, line, re.I) or re.search(NON_SOFTWARE, line, re.I)
        if product and ("project" not in found or (
            product.group().lower() == found['project'].title.lower()
            and not PREP_BEFORE_PRODUCT.search(line[:product.start()])
        )):
            sub = _subclause_for(line, product.start(), product.end())
            p_status = _product_status(sub, line, product.start())
            label = product.group()
            if has(r"bakery|బేకరీ|बेकरी|ಬೇಕರಿ", sub):
                label = "Bakery " + label
            elif has(r"portfolio", sub):
                label = "Portfolio " + label
            elif has(r"hospital|clinic", sub):
                label = "Hospital " + label
            elif has(r"food delivery", sub):
                label = "Food delivery " + label
            anchor = re.search(r"(?:bakery|portfolio|hospital|food delivery)?\s*(?:" + PRODUCT + "|" + NON_SOFTWARE + ")", sub, re.I)
            quote = anchor.group().strip() if p_status == "Confirmed" and anchor else sub.strip()
            found["project"] = decision(
                "project",
                p_status,
                [quote],
                title=label,
                meaning=label,
                deliverable=p_status == "Confirmed",
                ask=f"Is the {label} part of the first release?",
            )

            statements.append(found["project"])

        for amb_key, amb_pat in AMBIGUOUS_PATTERNS:
            m = re.search(amb_pat, line, re.I)
            if not m or amb_key in found:
                continue
            sub = _subclause_for(line, m.start(), m.end())
            if NEGATIVE.search(sub):
                continue
            term = m.group().strip()
            meaning = f"The term “{term}” lacks measurable scope, quality, or timeline criteria."
            ask = ""
            if amb_key == "ambiguity_fast":
                if has(r"\b(?:build|deliver|launch|ready|turnaround)\b", sub):
                    meaning = "“Fast” appears to refer to delivery speed, which needs a target launch date."
                    ask = "What target launch date do you mean by “fast” delivery?"
                elif has(r"\b(?:load|response|performance|speed)\b", sub):
                    meaning = "“Fast” appears to refer to runtime performance, which needs target load metrics."
                    ask = "What page load or response-time expectations matter most?"
            found[amb_key] = decision(
                amb_key,
                "Ambiguous",
                [sub.strip()],
                title=f"Ambiguous expectation: “{term}”",
                meaning=meaning,
                ask=ask,
            )

        patterns: dict[str, str] = {
            "ordering": ORDER,
            "payment": PAY,
            "deadline": DEADLINE_RE,
            "budget": BUDGET_RE,
            "scale": SCALE_RE,
            "roles": r"\b(?:separate\s+.{0,30}\baccess|admin\s+and\s+\w+\s+access|login|permissions?|accounts?|roles?)\b",
            "notifications": r"\b(?:notifications?|alerts?|reminders?)\b",
            "content": r"(?:we|i|you|client|freelancer)\s+(?:will )?(?:supply|provide|write|send)\b.*(?:content|copy|photos?|text|images)",
            "hosting": r"(?:we|you|client|freelancer) (?:will )?(?:host|deploy)|hosting (?:by|provided)",
            "pages": r"\d+[- ]pages?|pages? (?:include|are)|(?:with\s+)?Home,?\s*About",
            "menu": r"\b(?:displaying\s+cakes\s+and\s+prices|cakes\s+and\s+prices|menu\s+and\s+prices|product\s+catalogue)\b",
            "features": r"\b(?:attendance(?:\s+and\s+leave)?\s+management|appointment\s+booking|book appointments?|check.in|clock.in)\b",
            "purpose": INFO,
            "audience": r"(?:intended for|target audience|designed for)\s+\w+",
            "platform": r"\b(?:android|ios|desktop only)\b",
            "design": r"(?:use|follow|match) (?:our |the )?(?:brand|style guide|mockup|design)",
            "languages": r"(?:in|support) (?:English|Telugu|Hindi|Hinglish)\b",
            "fulfilment": r"\b(?:pickup|shipping|local delivery|collection only)\b|డెలివరీ",
            "acceptance": r"\b(?:accepted when|acceptance criteria|approve when)\b",
        }
        for key, pattern in patterns.items():
            m = re.search(pattern, line, re.I)
            if not m:
                continue
            sub = _subclause_for(line, m.start(), m.end()).strip()
            if has(r"^(?:if|unless|when|except|for (?:admins?|customers?|guests?|staff)|in phase)\b", line):
                sub = line
            status: Status = "Excluded" if NEGATIVE.search(sub) else "Optional" if UNCERTAIN.search(sub) else "Confirmed"
            if key in {"budget", "deadline", "scale", "pages"} and re.search(r"\d,\d", line):
                sub = line
                status = "Excluded" if NEGATIVE.search(sub) else "Optional" if UNCERTAIN.search(sub) else "Confirmed"
            statements.append(decision(key, status, [sub], meaning=sub[:600]))
            found[key] = statements[-1]

        if not product and not any(q in line for c in found.values() for q in c.quotes):
            index = sha256(line.encode()).hexdigest()[:16]
            title = line[:70]
            neg_line = NEGATIVE.search(line)
            opt_line = UNCERTAIN.search(line)
            l_status: Status = "Excluded" if neg_line else "Optional" if opt_line else "Requires client clarification"
            found[f"detail_{index}"] = decision(
                f"detail_{index}",
                l_status,
                [line],
                title=title,
                ask=f"Which outcome would demonstrate that ‘{title}’ is satisfied?",
            )
    return found


def apply(
    source: str,
    domain: str,
    claims: dict[str, Claim],
    llm_profile: str = "",
) -> tuple[str, list[str]]:
    """Apply deterministic domain profile, capability traits, dependency rules, and suppression."""
    profile = detect_domain_profile(source, domain, llm_profile)

    if "project" in claims and claims["project"].status == "Excluded":
        profile = "other"

    prof_def = PROFILES.get(profile, {})
    essential = set(prof_def.get("essential", []))
    contextual = set(prof_def.get("contextual", []))
    optional_recs = set(prof_def.get("optional", []))
    irrelevant_set = set(prof_def.get("irrelevant", []))

    # Capability-driven generalization across unfamiliar domains
    if profile != "non_software_design" and profile != "other":
        if has(r"\b(?:booking|reservation|appointment|photography|event|slot|table)\b", source):
            essential.add("scheduling_rules")
            contextual.update(["notifications", "cancellation"])
            irrelevant_set -= {"scheduling_rules", "notifications", "cancellation"}
        if has(r"\b(?:menu|cakes?|products?|listings?|properties|courses?|packages?|catalogue|catalog)\b", source):
            contextual.update(["menu", "cms"])
            irrelevant_set -= {"menu", "cms"}
        if has(r"\b(?:enquiry|inquiry|real estate|property|photography|custom|bespoke|cakes?)\b", source):
            contextual.add("custom_enquiries")
            irrelevant_set.discard("custom_enquiries")
        if has(r"\b(?:bakery|restaurant|clinic|hospital|tuition|college|office|branch|location|real estate)\b", source):
            contextual.add("locations")
            irrelevant_set.discard("locations")
        if has(r"\b(?:management|tuition|college|attendance|admin|portal|students?|teachers?|employees?|staff)\b", source):
            essential.update(["roles", "security"])
            contextual.add("existing_process")
            irrelevant_set -= {"roles", "security", "existing_process"}
        if has(r"\b(?:crm|erp|whatsapp|calendar|biometric|spreadsheet|excel|integrate|integration)\b", source):
            contextual.add("integrations")
            irrelevant_set.discard("integrations")
        if has(r"\b(?:hours|cutoff|capacity|offline|campus|tuition|restaurant|clinic|hospital)\b", source):
            contextual.add("operating_constraints")
            irrelevant_set.discard("operating_constraints")

    # Dynamic triggers
    if has(r"\b(login|permissions?|accounts?|admin|staff access|employee access)\b", source) and not has(
        r"\bno (?:login|accounts?)\b", source
    ):
        essential.add("roles")
        irrelevant_set.discard("roles")
    if has(r"\b(?:concurrent|peak traffic|large scale|high volume|thousands of users|\d+\s+(?:employees?|students?|users?))\b", source):
        contextual.add("scale")
        irrelevant_set.discard("scale")
    if has(r"\b(?:patient records|personal data|customer data|medical records|employees?|students?|attendance|leave)\b", source):
        essential.add("security")
        irrelevant_set.discard("security")
    if has(r"\b(?:ongoing support|maintenance|post.launch support)\b", source):
        contextual.add("maintenance")
    if has(r"multilingual|multiple languages|bilingual", source):
        contextual.add("languages")
    if "ambiguity_modern" in claims or "simplicity" in claims:
        contextual.discard("design")

    # Adaptive dependency reasoning for ordering / commerce / payments
    order = claims.get("ordering")
    order_absent = not order or order.status in {"Missing", "Requires client clarification"}
    info = has(INFO, source)
    order_forbidden = info or (order is not None and order.status == "Excluded")
    suppressed: list[str] = []

    if order_forbidden:
        for pool in (essential, contextual, optional_recs):
            pool.difference_update(COMMERCE | {"ordering", "payment"})
        for key, claim in list(claims.items()):
            if claim.status == "Excluded":
                continue
            if key in COMMERCE or has(r"\b(cart|checkout|shipping|pickup|fulfilment|fulfillment|cancellation)\b", claim.title):
                claims.pop(key)
                suppressed.append(f"r_{key}")
            elif key == "ordering" and order_absent:
                claims.pop(key)
                suppressed.append("r_ordering")
            elif key == "payment" and claim.status in {"Missing", "Requires client clarification"}:
                claims.pop(key)
                suppressed.append("r_payment")
        if "payment" in claims and claims["payment"].status == "Confirmed" and not has(
            r"pay(?:ments?)? (?:for|towards)|deposit|invoice|donation", source
        ):
            essential.add("payment_purpose")
            payment = claims["payment"]
            payment.dependencies = sorted(set(payment.dependencies) | {"payment_purpose"})
            payment.consequences = "The payment purpose determines which payment method is suitable."
            payment.why_it_matters = "Identify the transaction before selecting a payment method."
    elif order and order.status == "Confirmed":
        essential.update(["payment", "fulfilment"])
        contextual.add("cancellation")
    elif profile == "bakery_website" and order_absent:
        essential.add("ordering")

    # Suppress irrelevant dimensions not explicitly mentioned in source
    for irr in sorted(irrelevant_set):
        if irr in claims and claims[irr].quotes:
            continue
        if irr in claims and claims[irr].status in {"Missing", "Optional", "Requires client clarification"}:
            claims.pop(irr)
            suppressed.append(f"r_{irr}")
        elif irr not in claims:
            suppressed.append(f"r_{irr}")

    # Populate missing essential, contextual, and optional recommendation items deterministically
    for key in sorted(essential):
        if key not in claims:
            claims[key] = decision(key, "Missing")
    for key in sorted(contextual):
        if key not in claims and key not in essential:
            claims[key] = decision(key, "Requires client clarification")
    for key in sorted(optional_recs):
        if key not in claims and key not in essential and key not in contextual:
            claims[key] = decision(key, "Optional")

    # Refine bakery purpose options when ordering is already handled
    if (order_forbidden or "ordering" in claims) and "purpose" in claims:
        claims["purpose"].options = [x for x in claims["purpose"].options if "order" not in x.lower()]
        if claims["purpose"].status == "Missing" and profile == "bakery_website":
            claims["purpose"].options = ["Browse the menu", "Visit the shop", "Enquire about cakes"]

    # Conditional ordering branch: payment & fulfilment depend on q_ordering == "Yes"
    if not order_forbidden and "ordering" in claims:
        parent = claims["ordering"]
        if parent.status in ("Missing", "Optional", "Ambiguous", "Requires client clarification"):
            parent.question = DIMS["ordering"]["question"]
            parent.kind = DIMS["ordering"]["kind"]
            parent.options = list(DIMS["ordering"]["options"])
            for key in ("payment", "fulfilment", "cancellation"):
                if key in claims and not claims[key].quotes and claims[key].status in {"Missing", "Requires client clarification", "Optional"}:
                    del claims[key]

    if order and order.status == "Contradictory":
        for key, claim in list(claims.items()):
            if (key in COMMERCE | {"payment", "payment_purpose"} or claim.parent == "ordering") and not claim.quotes:
                suppressed.append("r_" + key)
                del claims[key]
    return profile, sorted(set(suppressed) - {'r_' + key for key in claims})
