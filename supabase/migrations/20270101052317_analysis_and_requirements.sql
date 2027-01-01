-- Migration 0002: Immutable AI analyses, requirements, evidence spans, and deliverables

-- 6. AI analyses (immutable historical snapshots)
CREATE TABLE IF NOT EXISTS public.ai_analyses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    client_request_id UUID,
    version_number INTEGER NOT NULL DEFAULT 1 CHECK (version_number >= 1),
    mode TEXT NOT NULL CHECK (mode IN ('gemini', 'rules')),
    model_name TEXT,
    checklist_version TEXT NOT NULL,
    language TEXT NOT NULL,
    interpretation TEXT NOT NULL,
    domain TEXT NOT NULL DEFAULT 'other',
    domain_profile TEXT NOT NULL DEFAULT 'other',
    brief TEXT NOT NULL DEFAULT '',
    deliverables_summary JSONB NOT NULL DEFAULT '[]'::jsonb,
    explicit_facts JSONB NOT NULL DEFAULT '[]'::jsonb,
    interpretations_and_recommendations JSONB NOT NULL DEFAULT '[]'::jsonb,
    exploratory_suggestions JSONB NOT NULL DEFAULT '[]'::jsonb,
    unresolved_decisions JSONB NOT NULL DEFAULT '[]'::jsonb,
    exclusions JSONB NOT NULL DEFAULT '[]'::jsonb,
    suppressed_irrelevant JSONB NOT NULL DEFAULT '[]'::jsonb,
    workflow_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
    metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
    metric_explanations JSONB NOT NULL DEFAULT '{}'::jsonb,
    questionnaire_coverage INTEGER NOT NULL DEFAULT 0 CHECK (questionnaire_coverage BETWEEN 0 AND 100),
    raw_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
    warnings JSONB NOT NULL DEFAULT '[]'::jsonb,
    latency_ms INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (project_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_ai_analyses_project_id
    ON public.ai_analyses(project_id, created_at DESC);

ALTER TABLE public.ai_analyses ADD UNIQUE(id,project_id),
 ADD FOREIGN KEY(client_request_id,project_id) REFERENCES public.client_requests(id,project_id) ON DELETE SET NULL (client_request_id);

ALTER TABLE public.projects
    ADD CONSTRAINT fk_projects_latest_analysis
    FOREIGN KEY (latest_analysis_id,id) REFERENCES public.ai_analyses(id,project_id) ON DELETE SET NULL (latest_analysis_id);

-- 7. Requirements extracted per analysis
CREATE TABLE IF NOT EXISTS public.requirements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    analysis_id UUID NOT NULL,
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    canonical_id TEXT NOT NULL CHECK (length(trim(canonical_id)) > 0),
    title TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN (
        'Confirmed', 'Excluded', 'Ambiguous', 'Contradictory',
        'Missing', 'Optional', 'Requires client clarification', 'Client clarification'
    )),
    discovery_category TEXT NOT NULL DEFAULT 'essential_unresolved' CHECK (discovery_category IN (
        'confirmed_fact', 'essential_unresolved', 'contextually_relevant',
        'conditional', 'optional_recommendation', 'explicit_exclusion', 'contradiction'
    )),
    fact_type TEXT NOT NULL DEFAULT 'unresolved_decision' CHECK (fact_type IN (
        'explicit_fact', 'unresolved_decision', 'interpretation',
        'recommendation', 'exclusion', 'conflict'
    )),
    interpretation TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    why_it_matters TEXT NOT NULL DEFAULT '',
    consequences TEXT NOT NULL DEFAULT '',
    suggested_clarification TEXT NOT NULL DEFAULT '',
    priority TEXT NOT NULL DEFAULT 'Normal' CHECK (priority IN ('High', 'Normal', 'Low')),
    blocking BOOLEAN NOT NULL DEFAULT FALSE,
    dependencies JSONB NOT NULL DEFAULT '[]'::jsonb,
    display_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (analysis_id, canonical_id)
);

CREATE INDEX IF NOT EXISTS idx_requirements_project_id
    ON public.requirements(project_id, analysis_id);

CREATE TRIGGER trg_requirements_updated_at
    BEFORE UPDATE ON public.requirements
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. Requirement evidence (Unicode code-point offsets & verbatim quotes)
CREATE TABLE IF NOT EXISTS public.requirement_evidence (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    requirement_id UUID NOT NULL REFERENCES public.requirements(id) ON DELETE CASCADE,
    quote TEXT NOT NULL CHECK (length(quote) > 0),
    start_offset INTEGER NOT NULL CHECK (start_offset >= 0),
    end_offset INTEGER NOT NULL CHECK (end_offset >= start_offset),
    evidence_source TEXT NOT NULL DEFAULT 'initial_request'
        CHECK (evidence_source IN ('initial_request', 'client_clarification')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_requirement_evidence_requirement_id
    ON public.requirement_evidence(requirement_id);

-- 9. Deliverables checklist
CREATE TABLE IF NOT EXISTS public.deliverables (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    analysis_id UUID,
    requirement_canonical_id TEXT,
    label TEXT NOT NULL CHECK (length(trim(label)) > 0),
    is_completed BOOLEAN NOT NULL DEFAULT FALSE,
    display_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_deliverables_project_id
    ON public.deliverables(project_id, display_order);

CREATE TRIGGER trg_deliverables_updated_at
    BEFORE UPDATE ON public.deliverables
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.ai_analyses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_analyses FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_analyses TO service_role;

ALTER TABLE public.requirements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.requirements FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.requirements TO service_role;

ALTER TABLE public.requirement_evidence ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.requirement_evidence FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.requirement_evidence TO service_role;

ALTER TABLE public.deliverables ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.deliverables FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.deliverables TO service_role;
ALTER TABLE public.requirements ADD FOREIGN KEY(analysis_id,project_id) REFERENCES public.ai_analyses(id,project_id) ON DELETE CASCADE;
ALTER TABLE public.deliverables ADD FOREIGN KEY(analysis_id,project_id) REFERENCES public.ai_analyses(id,project_id) ON DELETE SET NULL (analysis_id);
REVOKE UPDATE ON public.ai_analyses FROM service_role;
