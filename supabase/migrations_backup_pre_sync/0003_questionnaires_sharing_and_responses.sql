-- Migration 0003: Questionnaires, options, 5-language translations, immutable revisions, sharing, and atomic client responses

-- 10. Questionnaires
CREATE TABLE IF NOT EXISTS public.questionnaires (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    analysis_id UUID REFERENCES public.ai_analyses(id) ON DELETE SET NULL,
    title TEXT NOT NULL DEFAULT 'Client Questionnaire',
    status TEXT NOT NULL DEFAULT 'Draft'
        CHECK (status IN ('Draft', 'Published', 'Archived')),
    current_revision_number INTEGER NOT NULL DEFAULT 0 CHECK (current_revision_number >= 0),
    default_language TEXT NOT NULL DEFAULT 'en'
        CHECK (default_language IN ('en', 'te', 'hi', 'mr', 'kn')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_questionnaires_project_id
    ON public.questionnaires(project_id);

CREATE TRIGGER trg_questionnaires_updated_at
    BEFORE UPDATE ON public.questionnaires
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 11. Questionnaire questions (editable draft state)
CREATE TABLE IF NOT EXISTS public.questionnaire_questions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    questionnaire_id UUID NOT NULL REFERENCES public.questionnaires(id) ON DELETE CASCADE,
    canonical_id TEXT NOT NULL CHECK (length(trim(canonical_id)) > 0),
    requirement_canonical_id TEXT NOT NULL,
    label TEXT NOT NULL CHECK (length(trim(label)) > 0),
    question_type TEXT NOT NULL CHECK (question_type IN (
        'radio', 'checkbox', 'select', 'date', 'number', 'text', 'long'
    )),
    required BOOLEAN NOT NULL DEFAULT FALSE,
    priority TEXT NOT NULL DEFAULT 'Normal' CHECK (priority IN ('High', 'Normal', 'Low')),
    tier TEXT NOT NULL DEFAULT 'essential'
        CHECK (tier IN ('essential', 'recommended', 'optional', 'conditional')),
    category TEXT NOT NULL DEFAULT '',
    group_name TEXT NOT NULL DEFAULT 'General',
    why_it_matters TEXT NOT NULL DEFAULT '',
    allow_other BOOLEAN NOT NULL DEFAULT TRUE,
    allow_unsure BOOLEAN NOT NULL DEFAULT TRUE,
    parent_question_canonical_id TEXT,
    trigger_option_value TEXT,
    display_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (questionnaire_id, canonical_id)
);

CREATE INDEX IF NOT EXISTS idx_questionnaire_questions_order
    ON public.questionnaire_questions(questionnaire_id, display_order);

CREATE TRIGGER trg_questionnaire_questions_updated_at
    BEFORE UPDATE ON public.questionnaire_questions
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 12. Question options (canonical option values)
CREATE TABLE IF NOT EXISTS public.question_options (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id UUID NOT NULL REFERENCES public.questionnaire_questions(id) ON DELETE CASCADE,
    option_value TEXT NOT NULL CHECK (length(trim(option_value)) > 0),
    label TEXT NOT NULL CHECK (length(trim(label)) > 0),
    display_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (question_id, option_value)
);

-- 13. Questionnaire translations (en, te, hi, mr, kn preserving canonical IDs)
CREATE TABLE IF NOT EXISTS public.questionnaire_translations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    questionnaire_id UUID NOT NULL REFERENCES public.questionnaires(id) ON DELETE CASCADE,
    question_id UUID NOT NULL REFERENCES public.questionnaire_questions(id) ON DELETE CASCADE,
    language_code TEXT NOT NULL CHECK (language_code IN ('en', 'te', 'hi', 'mr', 'kn')),
    translated_label TEXT NOT NULL CHECK (length(trim(translated_label)) > 0),
    translated_why_it_matters TEXT NOT NULL DEFAULT '',
    translated_options JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (question_id, language_code)
);

CREATE TRIGGER trg_questionnaire_translations_updated_at
    BEFORE UPDATE ON public.questionnaire_translations
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 14a. Immutable published questionnaire revisions
CREATE TABLE IF NOT EXISTS public.questionnaire_revisions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    questionnaire_id UUID NOT NULL REFERENCES public.questionnaires(id) ON DELETE CASCADE,
    revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
    snapshot JSONB NOT NULL,
    published_by_freelancer_id UUID REFERENCES public.freelancer_profiles(id) ON DELETE SET NULL,
    published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (questionnaire_id, revision_number)
);

-- 14b. Secure questionnaire share links (opaque token digest, bound to immutable revision)
CREATE TABLE IF NOT EXISTS public.questionnaire_share_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    questionnaire_id UUID NOT NULL REFERENCES public.questionnaires(id) ON DELETE CASCADE,
    revision_id UUID NOT NULL REFERENCES public.questionnaire_revisions(id) ON DELETE RESTRICT,
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    guest_session_id UUID REFERENCES public.guest_sessions(id) ON DELETE CASCADE,
    token_digest TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'Pending'
        CHECK (status IN (
            'Pending', 'Client Updated', 'Reviewed',
            'Needs Clarification', 'Expired', 'Revoked'
        )),
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    submitted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_share_links_project_id
    ON public.questionnaire_share_links(project_id);

CREATE INDEX IF NOT EXISTS idx_share_links_expires_at
    ON public.questionnaire_share_links(expires_at)
    WHERE status = 'Pending';

CREATE TRIGGER trg_share_links_updated_at
    BEFORE UPDATE ON public.questionnaire_share_links
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 15. Client submissions (one submission per share link prevents duplicates)
CREATE TABLE IF NOT EXISTS public.client_submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    share_link_id UUID NOT NULL UNIQUE REFERENCES public.questionnaire_share_links(id) ON DELETE CASCADE,
    questionnaire_id UUID NOT NULL REFERENCES public.questionnaires(id) ON DELETE CASCADE,
    revision_id UUID NOT NULL REFERENCES public.questionnaire_revisions(id) ON DELETE RESTRICT,
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    answer_language TEXT NOT NULL DEFAULT 'en'
        CHECK (answer_language IN ('en', 'te', 'hi', 'mr', 'kn')),
    review_status TEXT NOT NULL DEFAULT 'Pending Review'
        CHECK (review_status IN ('Pending Review', 'Reviewed', 'Applied', 'Rejected')),
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ,
    reviewed_by_freelancer_id UUID REFERENCES public.freelancer_profiles(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_client_submissions_project_id
    ON public.client_submissions(project_id, submitted_at DESC);

-- 16. Client answers (canonical option values + original custom text)
CREATE TABLE IF NOT EXISTS public.client_answers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id UUID NOT NULL REFERENCES public.client_submissions(id) ON DELETE CASCADE,
    question_canonical_id TEXT NOT NULL,
    selected_option_values JSONB NOT NULL DEFAULT '[]'::jsonb,
    custom_answer_text TEXT NOT NULL DEFAULT '',
    answer_language TEXT NOT NULL DEFAULT 'en'
        CHECK (answer_language IN ('en', 'te', 'hi', 'mr', 'kn')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (submission_id, question_canonical_id)
);

-- Immutability guard for published questionnaire revisions
CREATE OR REPLACE FUNCTION public.prevent_immutable_revision_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'Published questionnaire revisions are immutable';
END;
$$;

CREATE TRIGGER trg_questionnaire_revisions_immutable
    BEFORE UPDATE OR DELETE ON public.questionnaire_revisions
    FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_revision_mutation();
