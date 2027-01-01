"""Stateless orchestration. Only validated source facts enter the brief."""
from collections import Counter
import time

from app.intelligence.discovery import (
    BOOK,
    DIMS,
    INFO,
    ORDER,
    PAY,
    apply,
    canonical_key,
    category_for,
    fact_type_for,
    facts,
    has,
)
from app.intelligence.extraction.provider import Provider
from app.intelligence.questionnaire.i18n import localize_questions
from app.intelligence.resolution import resolve
from app.intelligence.verification.evidence import verify
from app.intelligence.workflow import build_workflow_steps
from app.schemas.analysis import (
    Analysis,
    Claim,
    Condition,
    Finding,
    LanguageCode,
    MetricDetail,
    Metrics,
    Question,
    QuestionTier,
)

GROUP_ORDER = [
    "Project Scope & Goals",
    "Features & Workflows",
    "Ordering & Payments",
    "Content & Design",
    "Operations & Hosting",
    "Budget, Timeline & Acceptance",
    "General",
]
TIER_ORDER: list[QuestionTier] = ["essential", "recommended", "conditional", "optional"]


def _group_rank(group: str) -> int:
    return GROUP_ORDER.index(group) if group in GROUP_ORDER else len(GROUP_ORDER)


def _tier_for(claim: Claim, profile: str, has_when: bool) -> QuestionTier:
    if has_when:
        return "conditional"
    cat = category_for(claim.key, claim.status, profile)
    if claim.status == "Optional" or cat == "optional_recommendation":
        return "optional"
    if claim.blocking or claim.status == "Contradictory" or cat == "essential_unresolved":
        return "essential"
    return "recommended"


def questions_for(claims: dict[str, Claim], ids: set[str], source: str = "", profile: str = "other") -> list[Question]:
    """Generate prioritised, tiered, deduplicated, grouped, parent-before-child questions."""
    result: dict[str, Question] = {}
    seen_labels: set[tuple[str, str]] = set()
    pending: set[str] = set()

    def emit(key: str) -> None:
        if key in result or key not in ids or key in pending:
            return
        claim = claims[key]
        if claim.status in {"Confirmed", "Excluded"}:
            return
        pending.add(key)
        when = None
        if claim.parent:
            p_key = canonical_key(claim.parent)
            emit(p_key)
            parent = result.get(p_key)
            if not parent or claim.trigger not in parent.options:
                pending.remove(key)
                return
            when = Condition(id=parent.id, value=claim.trigger)

        options = list(dict.fromkeys(
            x.strip() for x in claim.options
            if x.strip() and x.strip().casefold() not in {"other", "unsure", "not decided yet", "not sure", "not sure yet"}
        ))
        kind = claim.kind
        if kind in ("radio", "checkbox", "select") and not options:
            kind = "text"

        dim = DIMS.get(key)
        label = claim.question.strip()
        if len(label) < 8 or has(r"^(?:please )?clarify (?:this|your|the) requirement", label):
            label = dim["question"] if dim else f"What outcome should we agree on for {claim.title}?"

        req_id = "r_" + key
        dedupe_key = (label.casefold(), req_id)
        if dedupe_key in seen_labels:
            pending.remove(key)
            return
        seen_labels.add(dedupe_key)

        group = dim["group"] if dim else "Features & Workflows"
        why = claim.why_it_matters or claim.impact or (dim["why_it_matters"] if dim else "Clarifies project scope.")
        tier = _tier_for(claim, profile, when is not None)
        required = claim.blocking and tier != "optional"

        result[key] = Question(
            id="q_" + key,
            requirement=req_id,
            label=label,
            type=kind,
            options=options if kind in ("radio", "checkbox", "select") else [],
            category=claim.title,
            group=group,
            tier=tier,
            why_it_matters=why,
            allow_other=True,
            allow_unsure=True,
            priority=claim.priority,
            required=required,
            te=claim.telugu or None,
            when=when,
        )
        pending.remove(key)

    for key in sorted(
        ids,
        key=lambda k: (
            TIER_ORDER.index(_tier_for(claims[k], profile, bool(claims[k].parent))),
            not claims[k].blocking,
            ("High", "Normal", "Low").index(claims[k].priority),
            _group_rank(DIMS[k]["group"] if k in DIMS else "Features & Workflows"),
            k,
        ),
    ):
        emit(key)

    ordering = result.get("ordering")
    info_only = has(INFO, source) or any(
        c.key == "purpose" and c.status == "Confirmed" and "informational" in c.interpretation.lower()
        for c in claims.values()
    )
    if ordering and "Yes" in ordering.options and not info_only:
        for key in ("payment", "fulfilment"):
            if key not in claims and key not in result and key in DIMS:
                dim = DIMS[key]
                result[key] = Question(
                    id="q_" + key,
                    requirement="r_" + key,
                    label=dim["question"],
                    type=dim["kind"],
                    options=list(dim["options"]),
                    required=False,
                    priority="Normal",
                    tier="conditional",
                    category=dim["title"],
                    group=dim["group"],
                    why_it_matters=dim["why_it_matters"],
                    allow_other=True,
                    allow_unsure=True,
                    when=Condition(id=ordering.id, value="Yes"),
                )
    return list(result.values())


def _compute_metrics(findings: list[Finding], questions: list[Question]) -> Metrics:
    counts = Counter(r.status for r in findings)
    total = len(findings)
    confirmed = counts["Confirmed"]
    excluded = counts["Excluded"]
    missing = counts["Missing"]
    ambiguous = counts["Ambiguous"]
    contradictory = counts["Contradictory"]
    optional = counts["Optional"]
    clarification_needed = counts["Requires client clarification"]
    blocking = sum(1 for r in findings if r.blocking)

    known = confirmed + excluded
    clarity = round(100 * known / total) if total > 0 else 0

    core_findings = [
        r for r in findings
        if r.discovery_category != "optional_recommendation" and r.status != "Optional"
    ]
    core_resolved = sum(1 for r in core_findings if r.status in {"Confirmed", "Excluded"})
    completeness = round(100 * core_resolved / len(core_findings)) if core_findings else 100

    unresolved_ids = {r.id for r in findings if r.status not in {"Confirmed", "Excluded"}}
    covered_unresolved = {q.requirement for q in questions if q.requirement in unresolved_ids}
    questionnaire_coverage = round(100 * len(covered_unresolved) / len(unresolved_ids)) if unresolved_ids else 100

    base_conf = 100 if known > 0 else 0
    scope_confidence = max(0, min(100, base_conf - ambiguous * 15 - contradictory * 35 - blocking * 5))
    if contradictory > 0:
        scope_confidence = min(scope_confidence, 35)

    blocker_score = 100 if blocking == 0 else max(0, 100 - blocking * 20)
    project_readiness = max(0, min(100, round(0.45 * completeness + 0.35 * scope_confidence + 0.20 * blocker_score)))
    if contradictory > 0:
        project_readiness = min(project_readiness, 30)

    ready_for_development = contradictory == 0 and blocking == 0 and project_readiness >= 75
    if contradictory > 0:
        readiness_reason = (
            f"Not ready: {contradictory} unresolved contradiction(s) and {blocking} blocking decision(s) "
            "must be resolved before development."
        )
    elif blocking > 0:
        readiness_reason = f"Not ready: {blocking} blocking decision(s) require client confirmation."
    elif project_readiness < 75:
        readiness_reason = (
            f"Needs further clarification: completeness is {completeness}% and scope confidence is {scope_confidence}%."
        )
    else:
        readiness_reason = "Ready for development: all critical contradictions and blocking decisions are resolved."

    breakdown = {
        "clarity": MetricDetail(
            score=clarity,
            formula=f"round(100 * ({confirmed} confirmed + {excluded} excluded) / {total} total)",
            explanation="Share of all discovered items that are explicitly confirmed or excluded.",
            improvement_suggestion=(
                "Resolve open missing and contextual items via the questionnaire."
                if clarity < 70 else "Clarity is strong."
            ),
        ),
        "completeness": MetricDetail(
            score=completeness,
            formula=f"round(100 * {core_resolved} core_resolved / {len(core_findings)} core_items)",
            explanation="Share of essential and contextual scope decisions resolved (optional suggestions excluded).",
            improvement_suggestion=(
                f"Answer the {len(core_findings) - core_resolved} remaining core scope decision(s)."
                if completeness < 80 else "Core scope is well defined."
            ),
        ),
        "questionnaire_coverage": MetricDetail(
            score=questionnaire_coverage,
            formula=f"round(100 * {len(covered_unresolved)} covered_unresolved / {len(unresolved_ids)} unresolved)" if unresolved_ids else "100 (no unresolved items)",
            explanation="Percentage of unresolved decisions addressed by targeted questions.",
            improvement_suggestion="All unresolved items have corresponding clarification questions." if questionnaire_coverage == 100 else "Add questions for uncovered unresolved items.",
        ),
        "scope_confidence": MetricDetail(
            score=scope_confidence,
            formula=f"max(0, {base_conf} - 15*{ambiguous} - 35*{contradictory} - 5*{blocking})" + (" [capped <=35 due to contradiction]" if contradictory else ""),
            explanation="Confidence that the stated scope is unambiguous, consistent, and free of critical blockers.",
            improvement_suggestion=(
                "Resolve contradictions and clarify subjective terms (e.g. simple, affordable, modern)."
                if scope_confidence < 75 else "Stated scope is consistent and high-confidence."
            ),
        ),
        "project_readiness": MetricDetail(
            score=project_readiness,
            formula=f"round(0.45*{completeness} + 0.35*{scope_confidence} + 0.20*{blocker_score})" + (" [capped <=30 due to contradiction]" if contradictory else ""),
            explanation=readiness_reason,
            improvement_suggestion=(
                "Resolve all contradictions and blocking decisions first."
                if not ready_for_development else "Ready to proceed to estimation and build."
            ),
        ),
    }

    return Metrics(
        total=total,
        confirmed=confirmed,
        missing=missing,
        ambiguous=ambiguous,
        contradictory=contradictory,
        optional=optional,
        excluded=excluded,
        clarification_needed=clarification_needed,
        blocking=blocking,
        clarity=clarity,
        completeness=completeness,
        questionnaire_coverage=questionnaire_coverage,
        scope_confidence=scope_confidence,
        project_readiness=project_readiness,
        ready_for_development=ready_for_development,
        readiness_reason=readiness_reason,
        metrics_breakdown=breakdown,
    )


def analyse(source: str, provider: Provider | None, questionnaire_language: LanguageCode = "en") -> Analysis:
    started = time.perf_counter()
    statements: list[Claim] = []
    anchors = facts(source, statements)
    warnings: list[str] = []
    exploratory_suggestions: list[str] = []
    llm_profile = ""

    if provider:
        extraction = provider.extract(source, {k: v["title"] for k, v in DIMS.items()})
        warnings.append("AI interpretations and translations require review against original evidence.")
        language = extraction.language
        interpretation = extraction.interpretation
        domain = extraction.domain
        llm_profile = extraction.domain_profile
        model_claims = []
        for c in extraction.claims:
            ck = canonical_key(c.key)
            c_norm = c.model_copy(update={"key": ck})
            # Separate deterministic discovery from exploratory AI gap suggestions
            if c_norm.status == "Missing":
                continue
            if ck not in DIMS and ck != "project" and not c_norm.quotes:
                exploratory_suggestions.append(f"{c_norm.title}: {c_norm.interpretation}")
                continue
            # A real quote about a shop alone cannot confirm a transaction.
            transaction = {"ordering": ORDER, "payment": PAY}.get(ck)
            if (transaction and c_norm.status == "Confirmed"
                    and not all(has(transaction, quote) for quote in c_norm.quotes)):
                warnings.append("Rejected a transaction without explicit supporting language.")
                continue
            if verify(source, c_norm) is None:
                warnings.append("Rejected an unverified model finding.")
                continue
            model_claims.append(c_norm)
        if not model_claims:
            # Fallback to verified local anchors if LLM returned no grounded quotes
            if anchors:
                model_claims = []
                warnings.append("Model returned ungrounded claims; used verified source anchors.")
            else:
                raise ValueError("No valid source evidence")
    else:
        telugu = has(r"[\u0c00-\u0c7f]", source)
        hindi = has(r"[\u0900-\u097f]", source)
        latin = has("[a-z]", source)
        if has(r"[\u0c80-\u0cff]", source):
            language = "Kannada" + (" + Latin" if latin else "")
        elif has("नको|नाही|पाहिजे|आहे", source):
            language = "Marathi" + (" + Latin" if latin else "")
        elif telugu and latin:
            language = "Telugu + Latin"
        elif telugu:
            language = "Telugu"
        elif hindi and latin:
            language = "Hindi + Latin"
        elif hindi:
            language = "Hindi"
        elif latin:
            language = "Latin (unverified)"
        else:
            language = "Unknown"
        domain = "website" if has(r"\b(?:website|web site|site)\b|వెబ్‌సైట్|वेबसाइट", source) else (
            "application" if has(r"\b(?:application|mobile app|app|dashboard|portal|platform)\b|యాప్|ऐप", source) else "other"
        )
        model_claims = []
        interpretation = anchors["project"].title if "project" in anchors else "Source review"
        warnings.append("Rules only. No AI extraction or translation. Review applicability and wording.")

    statements.extend(c for k, c in anchors.items() if c not in statements and (
        not provider or not k.startswith("detail_") or not model_claims
    ))
    statements.extend(c for c in model_claims if c.key != "project" or "project" not in anchors)
    claims, histories = resolve(source, statements)
    pre_apply_keys = set(claims.keys())
    profile, suppressed_irrelevant = apply(source, domain, claims, llm_profile)
    spans = {}
    for key, claim in claims.items():
        if key not in pre_apply_keys and claim.status in {"Optional", "Requires client clarification"} and not claim.quotes:
            spans[key] = []
            continue
        evidence = verify(source, claim)
        if evidence is None:
            warnings.append("A finding lacked unique, polarity-consistent evidence.")
            continue
        if claim.status in {"Confirmed", "Excluded", "Optional"} or category_for(key, claim.status, profile) == "optional_recommendation":
            claim.blocking = False
        spans[key] = histories.get(key, []) + evidence
    if not spans:
        raise ValueError("No verifiable decisions")

    ids = set(spans)
    raw_questions = questions_for(claims, ids, source, profile)
    questions = localize_questions(raw_questions, questionnaire_language)
    if questionnaire_language != "en":
        warnings.append("Localized labels may include source-language fallback. Review before sharing.")
    prompts: dict[str, str] = {}
    for q in questions:
        prompts.setdefault(q.requirement, q.label)

    findings: list[Finding] = []
    deliverables: list[str] = []
    explicit_facts: list[str] = []
    exclusions: list[str] = []
    unresolved_decisions: list[str] = []
    interpretations_and_recommendations: list[str] = []

    for key in sorted(ids, key=lambda k: (k != "project", k)):
        c = claims[key]
        rid = "r_" + key
        disc_cat = category_for(key, c.status, profile)
        ftype = fact_type_for(c.status, disc_cat)
        dim = DIMS.get(key)
        why = c.why_it_matters or c.impact or (dim["why_it_matters"] if dim else "Defines project scope.")
        conseq = c.consequences or (dim["consequences"] if dim else "May cause scope or delivery misalignment.")
        deps = sorted({"r_" + canonical_key(dep) for dep in [*c.dependencies, c.parent] if canonical_key(dep) in ids and canonical_key(dep) != key})
        suggestion = prompts.get(rid, "")

        findings.append(
            Finding(
                id=rid,
                title=c.title,
                status=c.status,
                classification=c.status,
                discovery_category=disc_cat,
                fact_type=ftype,
                interpretation=c.interpretation,
                explanation=c.explanation,
                reason=c.explanation,
                impact=why,
                why_it_matters=why,
                consequences=conseq,
                suggestion=suggestion,
                suggested_clarification=suggestion,
                priority=c.priority,
                blocking=c.blocking,
                evidence=spans[key],
                related=deps,
                dependencies=deps,
            )
        )
        if c.deliverable and c.status == "Confirmed" and c.title not in deliverables:
            deliverables.append(c.title)

        if c.status == "Confirmed":
            explicit_facts.append(f"{c.title}: {c.interpretation}")
        elif c.status == "Excluded":
            exclusions.append(f"{c.title}: {c.interpretation}")
        elif c.status == "Optional" or disc_cat == "optional_recommendation":
            interpretations_and_recommendations.append(f"{c.title}: {c.interpretation}")
        else:
            unresolved_decisions.append(f"[{c.status}] {c.title}: {c.interpretation}")

    rejected = any(w.startswith(("Rejected", "Model returned", "A finding lacked")) for w in warnings)
    if rejected or histories or any(r.status == "Contradictory" or len(r.evidence) > 1 for r in findings):
        interpretation = " ".join(
            f"{r.status}: {r.interpretation}" for r in findings
            if r.evidence and not r.id.startswith('r_detail_')
        )
    metrics = _compute_metrics(findings, questions)
    workflow_steps = build_workflow_steps(findings, questions)
    brief = "\n".join(
        [
            interpretation,
            *(f"{r.status} · {r.title} — {r.interpretation}" for r in findings),
        ]
    )
    latency_ms = int((time.perf_counter() - started) * 1000)

    return Analysis(
        source=source,
        language=language,
        interpretation=interpretation,
        domain=domain,
        domain_profile=profile,
        requirements=findings,
        questions=questions,
        workflow_steps=workflow_steps,
        metrics=metrics,
        clarity=metrics.clarity,
        brief=brief,
        deliverables=deliverables,
        explicit_facts=explicit_facts,
        interpretations_and_recommendations=interpretations_and_recommendations,
        exploratory_suggestions=exploratory_suggestions,
        unresolved_decisions=unresolved_decisions,
        exclusions=exclusions,
        suppressed_irrelevant=suppressed_irrelevant,
        mode="gemini" if provider else "rules",
        model=provider.name if provider else None,
        checklist_version=BOOK["version"],
        latency_ms=latency_ms,
        warnings=warnings,
    )
