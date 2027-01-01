-- Migration 0004: Version history, expectation alignment, approvals, notifications, activity, resources, and atomic submission RPC

-- 17. Project versions (immutable once Approved)
CREATE TABLE IF NOT EXISTS public.project_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    previous_version_id UUID,
    version_number INTEGER NOT NULL CHECK (version_number >= 1),
    label TEXT NOT NULL,
    source_text TEXT NOT NULL,
    brief_snapshot TEXT NOT NULL DEFAULT '',
    requirements_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
    deliverables_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
    metrics_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
    approval_status TEXT NOT NULL DEFAULT 'Draft'
        CHECK (approval_status IN ('Draft', 'Pending Approval', 'Approved', 'Superseded')),
    approved_at TIMESTAMPTZ,
    approved_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (project_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_project_versions_project_id
    ON public.project_versions(project_id, version_number DESC);

-- Prevent mutation of Approved project versions
CREATE OR REPLACE FUNCTION public.guard_approved_project_version()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
    IF TG_OP='DELETE' AND NOT EXISTS(SELECT FROM public.projects WHERE id=OLD.project_id) THEN RETURN OLD; END IF;
    IF OLD.approval_status='Approved' THEN
        RAISE EXCEPTION 'Approved project version % is immutable', OLD.version_number;
    END IF;
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_project_versions_immutable
    BEFORE UPDATE OR DELETE ON public.project_versions
    FOR EACH ROW EXECUTE FUNCTION public.guard_approved_project_version();

-- 18. Version changes (selective reapproval & diff tracking)
CREATE TABLE IF NOT EXISTS public.version_changes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    version_id UUID NOT NULL REFERENCES public.project_versions(id) ON DELETE CASCADE,
    change_type TEXT NOT NULL CHECK (change_type IN ('added', 'modified', 'removed')),
    requirement_canonical_id TEXT NOT NULL,
    summary TEXT NOT NULL,
    previous_value JSONB,
    new_value JSONB,
    change_source TEXT NOT NULL CHECK (change_source IN (
        'initial_brief', 'client_submission', 'freelancer_edit', 'alignment_resolution'
    )),
    requires_reapproval BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_version_changes_version_id
    ON public.version_changes(version_id);

-- 19. Expectation interpretations (two-sided independent submissions)
CREATE TABLE IF NOT EXISTS public.expectation_interpretations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    version_id UUID,
    freelancer_interpretation TEXT NOT NULL DEFAULT '',
    client_interpretation TEXT NOT NULL DEFAULT '',
    freelancer_submitted_at TIMESTAMPTZ,
    client_submitted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_expectation_interpretations_updated_at
    BEFORE UPDATE ON public.expectation_interpretations
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 20. Alignment conflicts
CREATE TABLE IF NOT EXISTS public.alignment_conflicts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    interpretation_id UUID NOT NULL,
    requirement_canonical_id TEXT,
    conflict_summary TEXT NOT NULL,
    freelancer_position TEXT NOT NULL DEFAULT '',
    client_position TEXT NOT NULL DEFAULT '',
    severity TEXT NOT NULL DEFAULT 'Normal' CHECK (severity IN ('High', 'Normal', 'Low')),
    status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Proposed', 'Agreed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_alignment_conflicts_updated_at
    BEFORE UPDATE ON public.alignment_conflicts
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 21. Proposed resolutions (mutual approval required; edits invalidate prior approvals)
CREATE TABLE IF NOT EXISTS public.proposed_resolutions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conflict_id UUID NOT NULL,
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    revision_number INTEGER NOT NULL DEFAULT 1 CHECK (revision_number >= 1),
    proposal_text TEXT NOT NULL CHECK (length(trim(proposal_text)) > 0),
    freelancer_accepted BOOLEAN NOT NULL DEFAULT FALSE,
    client_accepted BOOLEAN NOT NULL DEFAULT FALSE,
    freelancer_accepted_at TIMESTAMPTZ,
    client_accepted_at TIMESTAMPTZ,
    is_mutually_approved BOOLEAN GENERATED ALWAYS AS (freelancer_accepted AND client_accepted) STORED,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.invalidate_resolution_approvals_on_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
    IF NEW.proposal_text IS DISTINCT FROM OLD.proposal_text THEN
        NEW.revision_number = OLD.revision_number + 1;
        NEW.freelancer_accepted = FALSE;
        NEW.client_accepted = FALSE;
        NEW.freelancer_accepted_at = NULL;
        NEW.client_accepted_at = NULL;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_proposed_resolutions_invalidate
    BEFORE UPDATE ON public.proposed_resolutions
    FOR EACH ROW EXECUTE FUNCTION public.invalidate_resolution_approvals_on_change();

CREATE TRIGGER trg_proposed_resolutions_updated_at
    BEFORE UPDATE ON public.proposed_resolutions
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 22. Approval records (revision-specific audit log)
CREATE TABLE IF NOT EXISTS public.approval_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    version_id UUID,
    resolution_id UUID,
    actor_role TEXT NOT NULL CHECK (actor_role IN ('freelancer', 'client')),
    actor_id UUID,
    scope_item_key TEXT,
    approved_revision INTEGER NOT NULL DEFAULT 1 CHECK (approved_revision >= 1),
    status TEXT NOT NULL DEFAULT 'Approved' CHECK (status IN ('Approved', 'Invalidated', 'Revoked')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_approval_records_project_id
    ON public.approval_records(project_id, created_at DESC);

-- 23. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    freelancer_id UUID REFERENCES public.freelancer_profiles(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_freelancer_unread
    ON public.notifications(freelancer_id, is_read, created_at DESC)
    WHERE freelancer_id IS NOT NULL;

-- 24. Activity history
CREATE TABLE IF NOT EXISTS public.activity_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    actor_role TEXT NOT NULL CHECK (actor_role IN ('freelancer', 'client', 'guest', 'system')),
    event_type TEXT NOT NULL,
    description TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_history_project_id
    ON public.activity_history(project_id, created_at DESC);

-- 25. Resource and asset tracking
CREATE TABLE IF NOT EXISTS public.project_resources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    owner_role TEXT NOT NULL CHECK (owner_role IN ('client', 'freelancer')),
    is_required BOOLEAN NOT NULL DEFAULT TRUE,
    is_received BOOLEAN NOT NULL DEFAULT FALSE,
    notes TEXT NOT NULL DEFAULT '',
    received_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_project_resources_project_id
    ON public.project_resources(project_id);

CREATE TRIGGER trg_project_resources_updated_at
    BEFORE UPDATE ON public.project_resources
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Atomic client questionnaire submission (prevents duplicates & does not overwrite approved brief)
CREATE OR REPLACE FUNCTION public.submit_client_questionnaire(
    p_token_digest TEXT,
    p_answer_language TEXT,
    p_answers JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
DECLARE
    v_link public.questionnaire_share_links%ROWTYPE;
    v_project public.projects%ROWTYPE;
    v_submission_id UUID;
    v_item JSONB;
    questions JSONB;
BEGIN
    SELECT * INTO v_link
    FROM public.questionnaire_share_links
    WHERE token_digest = p_token_digest
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invalid share link';
    END IF;
    IF v_link.status = 'Revoked' OR v_link.revoked_at IS NOT NULL THEN
        RAISE EXCEPTION 'Share link has been revoked';
    END IF;
    IF v_link.status = 'Expired' OR v_link.expires_at <= NOW() THEN
        UPDATE public.questionnaire_share_links SET status = 'Expired' WHERE id = v_link.id;
        RAISE EXCEPTION 'Share link has expired';
    END IF;
    IF v_link.status <> 'Pending' THEN
        RAISE EXCEPTION 'Questionnaire has already been submitted';
    END IF;

    SELECT * INTO v_project FROM public.projects WHERE id = v_link.project_id;

    IF v_project.guest_session_id IS DISTINCT FROM v_link.guest_session_id THEN RAISE EXCEPTION 'Guest mismatch'; END IF;
    IF v_project.guest_session_id IS NOT NULL THEN
      PERFORM FROM public.guest_sessions WHERE id=v_project.guest_session_id AND status='active' AND expires_at>now() FOR SHARE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Inactive guest session'; END IF;
    END IF;
    SELECT coalesce(snapshot->'questions',snapshot) INTO questions FROM public.questionnaire_revisions WHERE id=v_link.revision_id;
    IF jsonb_typeof(questions) IS DISTINCT FROM 'array' OR jsonb_typeof(p_answers) IS DISTINCT FROM 'array' OR jsonb_array_length(p_answers)=0 THEN
      RAISE EXCEPTION 'Invalid questionnaire or answers';
    END IF;
    IF EXISTS (SELECT FROM jsonb_array_elements(p_answers) a WHERE NOT EXISTS(
      SELECT FROM jsonb_array_elements(questions) q WHERE coalesce(q->>'canonical_id',q->>'id')=a->>'question_canonical_id')
      OR jsonb_typeof(coalesce(a->'selected_option_values','[]')) <> 'array'
      OR (coalesce(a->'selected_option_values','[]')='[]' AND btrim(coalesce(a->>'custom_answer_text',''))='')) THEN
      RAISE EXCEPTION 'Unknown question or empty answer';
    END IF;
    IF EXISTS (SELECT FROM jsonb_array_elements(questions) q WHERE q->>'required'='true' AND coalesce(q->>'parent_question_canonical_id',q->'when'->>'id') IS NULL AND NOT EXISTS (
       SELECT FROM jsonb_array_elements(p_answers) a WHERE a->>'question_canonical_id'=coalesce(q->>'canonical_id',q->>'id'))) THEN RAISE EXCEPTION 'Required answer missing'; END IF;
    INSERT INTO public.client_submissions (
        share_link_id, questionnaire_id, revision_id, project_id, answer_language
    ) VALUES (
        v_link.id, v_link.questionnaire_id, v_link.revision_id, v_link.project_id, p_answer_language
    ) RETURNING id INTO v_submission_id;

    FOR v_item IN SELECT * FROM jsonb_array_elements(p_answers)
    LOOP
        INSERT INTO public.client_answers (
            submission_id, question_canonical_id, selected_option_values, custom_answer_text, answer_language
        ) VALUES (
            v_submission_id,
            v_item->>'question_canonical_id',
            COALESCE(v_item->'selected_option_values', '[]'::jsonb),
            COALESCE(v_item->>'custom_answer_text', ''),
            p_answer_language
        );
    END LOOP;

    UPDATE public.questionnaire_share_links
    SET status = 'Client Updated', submitted_at = NOW()
    WHERE id = v_link.id;

    UPDATE public.projects
    SET questionnaire_status = 'Client Updated', client_response_status = 'Submitted'
    WHERE id = v_link.project_id;

    INSERT INTO public.notifications (freelancer_id, project_id, event_type, title, message)
    VALUES (
        v_project.freelancer_id,
        v_link.project_id,
        'client_submission_received',
        'Client submitted questionnaire responses',
        'Review the updated client responses before creating the next project version.'
    );

    INSERT INTO public.activity_history (project_id, actor_role, event_type, description)
    VALUES (
        v_link.project_id,
        'client',
        'questionnaire_submitted',
        'Client submitted questionnaire responses for review.'
    );

    RETURN v_submission_id;
END;
$$;

-- Guest session expiration & cleanup helper
CREATE OR REPLACE FUNCTION public.cleanup_expired_guest_sessions()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
DECLARE
    v_count INTEGER;
BEGIN
    WITH expired AS (
        UPDATE public.guest_sessions
        SET status = 'expired'
        WHERE status = 'active' AND expires_at <= NOW()
        RETURNING id
    )
    UPDATE public.questionnaire_share_links qsl
    SET status = 'Expired'
    FROM expired e
    WHERE qsl.guest_session_id = e.id AND qsl.status = 'Pending';

    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$$;

-- Restrict privileged RPCs strictly to server service_role
REVOKE ALL ON FUNCTION public.submit_client_questionnaire(TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_client_questionnaire(TEXT, TEXT, JSONB) TO service_role;

REVOKE ALL ON FUNCTION public.cleanup_expired_guest_sessions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_guest_sessions() TO service_role;

ALTER TABLE public.project_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.project_versions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_versions TO service_role;

ALTER TABLE public.version_changes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.version_changes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.version_changes TO service_role;

ALTER TABLE public.expectation_interpretations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.expectation_interpretations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.expectation_interpretations TO service_role;

ALTER TABLE public.alignment_conflicts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.alignment_conflicts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.alignment_conflicts TO service_role;

ALTER TABLE public.proposed_resolutions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.proposed_resolutions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.proposed_resolutions TO service_role;

ALTER TABLE public.approval_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.approval_records FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.approval_records TO service_role;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notifications FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO service_role;

ALTER TABLE public.activity_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.activity_history FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.activity_history TO service_role;

ALTER TABLE public.project_resources ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.project_resources FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_resources TO service_role;
ALTER TABLE public.project_versions ADD UNIQUE(id,project_id), ADD FOREIGN KEY(previous_version_id,project_id) REFERENCES public.project_versions(id,project_id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE public.expectation_interpretations ADD UNIQUE(id,project_id), ADD FOREIGN KEY(version_id,project_id) REFERENCES public.project_versions(id,project_id) ON DELETE SET NULL(version_id);
ALTER TABLE public.alignment_conflicts ADD UNIQUE(id,project_id), ADD FOREIGN KEY(interpretation_id,project_id) REFERENCES public.expectation_interpretations(id,project_id) ON DELETE CASCADE;
ALTER TABLE public.proposed_resolutions ADD UNIQUE(id,project_id), ADD FOREIGN KEY(conflict_id,project_id) REFERENCES public.alignment_conflicts(id,project_id) ON DELETE CASCADE;
ALTER TABLE public.approval_records ADD FOREIGN KEY(resolution_id,project_id) REFERENCES public.proposed_resolutions(id,project_id) ON DELETE CASCADE,
 ADD FOREIGN KEY(version_id,project_id) REFERENCES public.project_versions(id,project_id) ON DELETE CASCADE;
ALTER TABLE public.notifications ADD FOREIGN KEY(project_id,freelancer_id) REFERENCES public.projects(id,freelancer_id) ON DELETE CASCADE;
