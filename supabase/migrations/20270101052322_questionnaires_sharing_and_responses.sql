-- Migration 0003: Questionnaires, options, 5-language translations, immutable revisions, sharing, and atomic client responses

-- 10. Questionnaires
CREATE TABLE IF NOT EXISTS public.questionnaires (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    analysis_id UUID,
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
    question_id UUID NOT NULL,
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
    questionnaire_id UUID NOT NULL,
    revision_id UUID NOT NULL,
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
    share_link_id UUID NOT NULL UNIQUE,
    questionnaire_id UUID NOT NULL REFERENCES public.questionnaires(id) ON DELETE CASCADE,
    revision_id UUID NOT NULL REFERENCES public.questionnaire_revisions(id) ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED,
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
SET search_path = pg_catalog
AS $$
BEGIN
    IF TG_OP='DELETE' AND NOT EXISTS (SELECT FROM public.questionnaires WHERE id=OLD.questionnaire_id) THEN RETURN OLD; END IF;
    RAISE EXCEPTION 'Published questionnaire revisions are immutable';
END;
$$;

CREATE TRIGGER trg_questionnaire_revisions_immutable
    BEFORE UPDATE OR DELETE ON public.questionnaire_revisions
    FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_revision_mutation();

ALTER TABLE public.questionnaires ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.questionnaires FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.questionnaires TO service_role;

ALTER TABLE public.questionnaire_questions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.questionnaire_questions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.questionnaire_questions TO service_role;

ALTER TABLE public.question_options ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.question_options FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.question_options TO service_role;

ALTER TABLE public.questionnaire_translations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.questionnaire_translations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.questionnaire_translations TO service_role;

ALTER TABLE public.questionnaire_revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.questionnaire_revisions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.questionnaire_revisions TO service_role;

ALTER TABLE public.questionnaire_share_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.questionnaire_share_links FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.questionnaire_share_links TO service_role;

ALTER TABLE public.client_submissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.client_submissions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_submissions TO service_role;

ALTER TABLE public.client_answers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.client_answers FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_answers TO service_role;
ALTER TABLE public.questionnaires ADD UNIQUE(id,project_id),
 ADD FOREIGN KEY(analysis_id,project_id) REFERENCES public.ai_analyses(id,project_id) ON DELETE SET NULL (analysis_id);
ALTER TABLE public.questionnaire_questions ADD UNIQUE(id,questionnaire_id);
ALTER TABLE public.questionnaire_translations ADD FOREIGN KEY(question_id,questionnaire_id) REFERENCES public.questionnaire_questions(id,questionnaire_id) ON DELETE CASCADE;
ALTER TABLE public.questionnaire_revisions ADD UNIQUE(id,questionnaire_id);
ALTER TABLE public.questionnaire_share_links ADD UNIQUE(id,questionnaire_id,revision_id,project_id),
 ADD FOREIGN KEY(questionnaire_id,project_id) REFERENCES public.questionnaires(id,project_id) ON DELETE CASCADE,
 ADD FOREIGN KEY(revision_id,questionnaire_id) REFERENCES public.questionnaire_revisions(id,questionnaire_id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE public.client_submissions ADD FOREIGN KEY(share_link_id,questionnaire_id,revision_id,project_id)
 REFERENCES public.questionnaire_share_links(id,questionnaire_id,revision_id,project_id) ON DELETE CASCADE;
CREATE FUNCTION public.guard_share_owner() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE owner_guest uuid; deadline timestamptz;
BEGIN
 SELECT guest_session_id INTO STRICT owner_guest FROM public.projects WHERE id=NEW.project_id;
 IF NEW.guest_session_id IS DISTINCT FROM owner_guest THEN RAISE EXCEPTION 'Guest ownership mismatch'; END IF;
 IF owner_guest IS NOT NULL THEN
 SELECT expires_at INTO deadline FROM public.guest_sessions WHERE id=owner_guest AND status='active' AND expires_at>now() FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Inactive guest session'; END IF;
 NEW.expires_at:=least(NEW.expires_at,deadline);
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER guard_share_owner BEFORE INSERT OR UPDATE OF project_id, guest_session_id, expires_at ON public.questionnaire_share_links FOR EACH ROW EXECUTE FUNCTION public.guard_share_owner();
