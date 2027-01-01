-- Migration 0004: Version history, expectation alignment, approvals, notifications, activity, resources, and atomic submission RPC

-- 17. Project versions (immutable once Approved)
CREATE TABLE IF NOT EXISTS public.project_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    previous_version_id UUID REFERENCES public.project_versions(id) ON DELETE RESTRICT,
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
AS $$
BEGIN
    IF OLD.approval_status = 'Approved' AND (
        NEW.label IS DISTINCT FROM OLD.label OR
        NEW.source_text IS DISTINCT FROM OLD.source_text OR
        NEW.brief_snapshot IS DISTINCT FROM OLD.brief_snapshot OR
        NEW.requirements_snapshot IS DISTINCT FROM OLD.requirements_snapshot OR
        NEW.deliverables_snapshot IS DISTINCT FROM OLD.deliverables_snapshot OR
        NEW.metrics_snapshot IS DISTINCT FROM OLD.metrics_snapshot
    ) THEN
        RAISE EXCEPTION 'Approved project version % is immutable', OLD.version_number;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_project_versions_immutable
    BEFORE UPDATE ON public.project_versions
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
    version_id UUID REFERENCES public.project_versions(id) ON DELETE SET NULL,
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
    interpretation_id UUID NOT NULL REFERENCES public.expectation_interpretations(id) ON DELETE CASCADE,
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
    conflict_id UUID NOT NULL REFERENCES public.alignment_conflicts(id) ON DELETE CASCADE,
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
    version_id UUID REFERENCES public.project_versions(id) ON DELETE CASCADE,
    resolution_id UUID REFERENCES public.proposed_resolutions(id) ON DELETE CASCADE,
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
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_link public.questionnaire_share_links%ROWTYPE;
    v_project public.projects%ROWTYPE;
    v_submission_id UUID;
    v_item JSONB;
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
SECURITY DEFINER
SET search_path = public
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

-- Restrict privileged SECURITY DEFINER RPCs strictly to server service_role
REVOKE ALL ON FUNCTION public.submit_client_questionnaire(TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_client_questionnaire(TEXT, TEXT, JSONB) TO service_role;

REVOKE ALL ON FUNCTION public.cleanup_expired_guest_sessions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_guest_sessions() TO service_role;
