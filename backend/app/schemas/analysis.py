from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


LanguageCode = Literal["en", "te", "hi", "mr", "kn"]


class Request(Strict):
    source: str = Field(min_length=1, max_length=12000, pattern=r"\S")
    questionnaire_language: LanguageCode = "en"


Status = Literal[
    "Confirmed",
    "Excluded",
    "Ambiguous",
    "Contradictory",
    "Missing",
    "Optional",
    "Requires client clarification",
]
DiscoveryCategory = Literal[
    "confirmed_fact",
    "essential_unresolved",
    "contextually_relevant",
    "conditional",
    "optional_recommendation",
    "explicit_exclusion",
    "contradiction",
]
FactType = Literal[
    "explicit_fact",
    "unresolved_decision",
    "interpretation",
    "recommendation",
    "exclusion",
    "conflict",
]
Kind = Literal["radio", "checkbox", "select", "date", "number", "text", "long"]
Priority = Literal["High", "Normal", "Low"]
QuestionTier = Literal["essential", "recommended", "optional", "conditional"]


class Claim(Strict):
    key: str = Field(pattern="^[a-z][a-z0-9_]{0,62}$")
    title: str = Field(min_length=1, max_length=120)
    status: Status
    interpretation: str = Field(min_length=1, max_length=600)
    explanation: str
    impact: str
    quotes: list[str]
    dependencies: list[str]
    blocking: bool
    priority: Priority
    deliverable: bool
    question: str
    kind: Kind
    options: list[str] = Field(max_length=10)
    telugu: str
    parent: str
    trigger: str
    consequences: str = ""
    why_it_matters: str = ""


class Extraction(Strict):
    language: str = Field(min_length=1, max_length=80)
    interpretation: str = Field(min_length=1, max_length=1000)
    domain: Literal["website", "application", "other"]
    domain_profile: str = "other"
    claims: list[Claim] = Field(min_length=1, max_length=50)


class Audit(Strict):
    supported_keys: list[str]
    summary_supported: bool


class Span(Strict):
    start_offset: int
    end_offset: int
    quote: str


class Finding(Strict):
    id: str
    title: str
    status: Status
    classification: Status
    discovery_category: DiscoveryCategory
    fact_type: FactType
    interpretation: str
    explanation: str
    reason: str
    impact: str
    why_it_matters: str
    consequences: str
    suggestion: str
    suggested_clarification: str
    priority: Priority
    blocking: bool
    related: list[str]
    dependencies: list[str]
    evidence: list[Span]


class Condition(Strict):
    id: str
    value: str


class Question(Strict):
    id: str
    requirement: str
    label: str
    type: Kind
    options: list[str]
    required: bool
    priority: Priority
    tier: QuestionTier = "essential"
    category: str
    group: str = "General"
    why_it_matters: str = ""
    allow_other: bool = True
    allow_unsure: bool = True
    canonical_options: list[str] | None = None
    canonical_when: Condition | None = None
    language_code: LanguageCode = "en"
    te: str | None = None
    when: Condition | None = None


class MetricDetail(Strict):
    score: int
    formula: str
    explanation: str
    improvement_suggestion: str


class Metrics(Strict):
    total: int
    confirmed: int
    missing: int
    ambiguous: int
    contradictory: int
    optional: int
    excluded: int
    clarification_needed: int = 0
    blocking: int
    clarity: int
    completeness: int = 0
    questionnaire_coverage: int
    scope_confidence: int = 0
    project_readiness: int = 0
    ready_for_development: bool = False
    readiness_reason: str = ""
    metrics_breakdown: dict[str, MetricDetail] = Field(default_factory=dict)


class WorkflowStep(Strict):
    id: str
    step_number: int
    title: str
    description: str
    actor: str
    status: Literal["confirmed", "blocked", "conditional", "optional"]
    requirement_id: str
    question_id: str | None = None
    next_steps: list[str] = Field(default_factory=list)


class Analysis(Strict):
    source: str
    language: str
    interpretation: str
    domain: str = "other"
    domain_profile: str = "other"
    requirements: list[Finding]
    questions: list[Question]
    workflow_steps: list[WorkflowStep] = Field(default_factory=list)
    metrics: Metrics
    clarity: int
    brief: str
    deliverables: list[str]
    explicit_facts: list[str] = Field(default_factory=list)
    interpretations_and_recommendations: list[str] = Field(default_factory=list)
    exploratory_suggestions: list[str] = Field(default_factory=list)
    unresolved_decisions: list[str] = Field(default_factory=list)
    exclusions: list[str] = Field(default_factory=list)
    suppressed_irrelevant: list[str] = Field(default_factory=list)
    mode: Literal["gemini", "rules"]
    model: str | None = None
    checklist_version: str
    latency_ms: int | None = None
    warnings: list[str]
