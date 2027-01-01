-- Migration 0005: Row Level Security (RLS) policies for all exposed application tables

-- Enable RLS on every table
ALTER TABLE public.freelancer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guest_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requirement_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deliverables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questionnaires ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questionnaire_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questionnaire_translations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questionnaire_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questionnaire_share_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.version_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expectation_interpretations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alignment_conflicts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proposed_resolutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_resources ENABLE ROW LEVEL SECURITY;

-- Freelancer profiles: strictly self-owned
CREATE POLICY freelancer_profiles_owner_all ON public.freelancer_profiles
    FOR ALL TO authenticated
    USING (id = auth.uid())
    WITH CHECK (id = auth.uid());

-- Clients: strictly owned by authenticated freelancer
CREATE POLICY clients_owner_all ON public.clients
    FOR ALL TO authenticated
    USING (freelancer_id = auth.uid())
    WITH CHECK (freelancer_id = auth.uid());

-- Projects: strictly owned by authenticated freelancer (guest projects are server-managed via digest)
CREATE POLICY projects_owner_all ON public.projects
    FOR ALL TO authenticated
    USING (freelancer_id = auth.uid())
    WITH CHECK (freelancer_id = auth.uid());

-- Guest sessions: deny direct anon/authenticated access (enforced via server-side token digest)
CREATE POLICY guest_sessions_deny_direct ON public.guest_sessions
    FOR ALL TO anon, authenticated
    USING (FALSE)
    WITH CHECK (FALSE);

-- Helper macro pattern: project-scoped tables owned by authenticated freelancer
CREATE POLICY client_requests_owner_all ON public.client_requests
    FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()));

CREATE POLICY ai_analyses_owner_all ON public.ai_analyses
    FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()));

CREATE POLICY requirements_owner_all ON public.requirements
    FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()));

CREATE POLICY requirement_evidence_owner_all ON public.requirement_evidence
    FOR ALL TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.requirements r
        JOIN public.projects p ON p.id = r.project_id
        WHERE r.id = requirement_id AND p.freelancer_id = auth.uid()
    ))
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.requirements r
        JOIN public.projects p ON p.id = r.project_id
        WHERE r.id = requirement_id AND p.freelancer_id = auth.uid()
    ));

CREATE POLICY deliverables_owner_all ON public.deliverables
    FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()));

CREATE POLICY questionnaires_owner_all ON public.questionnaires
    FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()));

CREATE POLICY questionnaire_questions_owner_all ON public.questionnaire_questions
    FOR ALL TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.questionnaires q
        JOIN public.projects p ON p.id = q.project_id
        WHERE q.id = questionnaire_id AND p.freelancer_id = auth.uid()
    ))
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.questionnaires q
        JOIN public.projects p ON p.id = q.project_id
        WHERE q.id = questionnaire_id AND p.freelancer_id = auth.uid()
    ));

CREATE POLICY question_options_owner_all ON public.question_options
    FOR ALL TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.questionnaire_questions qq
        JOIN public.questionnaires q ON q.id = qq.questionnaire_id
        JOIN public.projects p ON p.id = q.project_id
        WHERE qq.id = question_id AND p.freelancer_id = auth.uid()
    ))
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.questionnaire_questions qq
        JOIN public.questionnaires q ON q.id = qq.questionnaire_id
        JOIN public.projects p ON p.id = q.project_id
        WHERE qq.id = question_id AND p.freelancer_id = auth.uid()
    ));

CREATE POLICY questionnaire_translations_owner_all ON public.questionnaire_translations
    FOR ALL TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.questionnaires q
        JOIN public.projects p ON p.id = q.project_id
        WHERE q.id = questionnaire_id AND p.freelancer_id = auth.uid()
    ))
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.questionnaires q
        JOIN public.projects p ON p.id = q.project_id
        WHERE q.id = questionnaire_id AND p.freelancer_id = auth.uid()
    ));

CREATE POLICY questionnaire_revisions_owner_all ON public.questionnaire_revisions
    FOR ALL TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.questionnaires q
        JOIN public.projects p ON p.id = q.project_id
        WHERE q.id = questionnaire_id AND p.freelancer_id = auth.uid()
    ))
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.questionnaires q
        JOIN public.projects p ON p.id = q.project_id
        WHERE q.id = questionnaire_id AND p.freelancer_id = auth.uid()
    ));

CREATE POLICY share_links_owner_all ON public.questionnaire_share_links
    FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()));

CREATE POLICY client_submissions_owner_read ON public.client_submissions
    FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()));

CREATE POLICY client_answers_owner_read ON public.client_answers
    FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.client_submissions cs
        JOIN public.projects p ON p.id = cs.project_id
        WHERE cs.id = submission_id AND p.freelancer_id = auth.uid()
    ));

CREATE POLICY project_versions_owner_all ON public.project_versions
    FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()));

CREATE POLICY version_changes_owner_all ON public.version_changes
    FOR ALL TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.project_versions pv
        JOIN public.projects p ON p.id = pv.project_id
        WHERE pv.id = version_id AND p.freelancer_id = auth.uid()
    ))
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.project_versions pv
        JOIN public.projects p ON p.id = pv.project_id
        WHERE pv.id = version_id AND p.freelancer_id = auth.uid()
    ));

CREATE POLICY expectation_interpretations_owner_all ON public.expectation_interpretations
    FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()));

CREATE POLICY alignment_conflicts_owner_all ON public.alignment_conflicts
    FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()));

CREATE POLICY proposed_resolutions_owner_all ON public.proposed_resolutions
    FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()));

CREATE POLICY approval_records_owner_all ON public.approval_records
    FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()));

CREATE POLICY notifications_owner_all ON public.notifications
    FOR ALL TO authenticated
    USING (freelancer_id = auth.uid())
    WITH CHECK (freelancer_id = auth.uid());

CREATE POLICY activity_history_owner_all ON public.activity_history
    FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()));

CREATE POLICY project_resources_owner_all ON public.project_resources
    FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = auth.uid()));
