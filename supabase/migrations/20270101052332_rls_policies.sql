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
    USING (id = (select auth.uid()))
    WITH CHECK (id = (select auth.uid()));

-- Clients: strictly owned by authenticated freelancer
CREATE POLICY clients_owner_all ON public.clients
    FOR ALL TO authenticated
    USING (freelancer_id = (select auth.uid()))
    WITH CHECK (freelancer_id = (select auth.uid()));

-- Projects: strictly owned by authenticated freelancer (guest projects are server-managed via digest)
CREATE POLICY projects_owner_all ON public.projects
    FOR ALL TO authenticated
    USING (freelancer_id = (select auth.uid()))
    WITH CHECK (freelancer_id = (select auth.uid()));

-- Guest sessions: deny direct anon/authenticated access (enforced via server-side token digest)
CREATE POLICY guest_sessions_deny_direct ON public.guest_sessions
    FOR ALL TO anon, authenticated
    USING (FALSE)
    WITH CHECK (FALSE);

-- Helper macro pattern: project-scoped tables owned by authenticated freelancer
CREATE POLICY client_requests_owner_all ON public.client_requests
    FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = (select auth.uid())));

CREATE POLICY ai_analyses_owner_all ON public.ai_analyses
    FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = (select auth.uid())));

CREATE POLICY requirements_owner_all ON public.requirements
    FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = (select auth.uid())));

CREATE POLICY requirement_evidence_owner_all ON public.requirement_evidence
    FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.requirements r
        JOIN public.projects p ON p.id = r.project_id
        WHERE r.id = requirement_id AND p.freelancer_id = (select auth.uid())
    ));

CREATE POLICY deliverables_owner_all ON public.deliverables
    FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = (select auth.uid())))
    WITH CHECK (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = (select auth.uid())));

CREATE POLICY questionnaires_owner_all ON public.questionnaires
    FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = (select auth.uid())));

CREATE POLICY questionnaire_questions_owner_all ON public.questionnaire_questions
    FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.questionnaires q
        JOIN public.projects p ON p.id = q.project_id
        WHERE q.id = questionnaire_id AND p.freelancer_id = (select auth.uid())
    ));

CREATE POLICY question_options_owner_all ON public.question_options
    FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.questionnaire_questions qq
        JOIN public.questionnaires q ON q.id = qq.questionnaire_id
        JOIN public.projects p ON p.id = q.project_id
        WHERE qq.id = question_id AND p.freelancer_id = (select auth.uid())
    ));

CREATE POLICY questionnaire_translations_owner_all ON public.questionnaire_translations
    FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.questionnaires q
        JOIN public.projects p ON p.id = q.project_id
        WHERE q.id = questionnaire_id AND p.freelancer_id = (select auth.uid())
    ));

CREATE POLICY questionnaire_revisions_owner_all ON public.questionnaire_revisions
    FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.questionnaires q
        JOIN public.projects p ON p.id = q.project_id
        WHERE q.id = questionnaire_id AND p.freelancer_id = (select auth.uid())
    ));

CREATE POLICY share_links_owner_all ON public.questionnaire_share_links
    FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = (select auth.uid())));

CREATE POLICY client_submissions_owner_read ON public.client_submissions
    FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = (select auth.uid())));

CREATE POLICY client_answers_owner_read ON public.client_answers
    FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.client_submissions cs
        JOIN public.projects p ON p.id = cs.project_id
        WHERE cs.id = submission_id AND p.freelancer_id = (select auth.uid())
    ));

CREATE POLICY project_versions_owner_all ON public.project_versions
    FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = (select auth.uid())));

CREATE POLICY version_changes_owner_all ON public.version_changes
    FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.project_versions pv
        JOIN public.projects p ON p.id = pv.project_id
        WHERE pv.id = version_id AND p.freelancer_id = (select auth.uid())
    ));

CREATE POLICY expectation_interpretations_owner_all ON public.expectation_interpretations
    FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = (select auth.uid())));

CREATE POLICY alignment_conflicts_owner_all ON public.alignment_conflicts
    FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = (select auth.uid())));

CREATE POLICY proposed_resolutions_owner_all ON public.proposed_resolutions
    FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = (select auth.uid())));

CREATE POLICY approval_records_owner_all ON public.approval_records
    FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = (select auth.uid())));

CREATE POLICY notifications_owner_all ON public.notifications
    FOR ALL TO authenticated
    USING (freelancer_id = (select auth.uid()))
    WITH CHECK (freelancer_id = (select auth.uid()));

CREATE POLICY activity_history_owner_all ON public.activity_history
    FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = (select auth.uid())));

CREATE POLICY project_resources_owner_all ON public.project_resources
    FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.freelancer_id = (select auth.uid())));

-- All writes via FastAPI except the following user-managed fields.
GRANT SELECT ON public.freelancer_profiles, public.clients, public.projects, public.client_requests, public.ai_analyses, public.requirements, public.requirement_evidence, public.deliverables, public.questionnaires, public.questionnaire_questions, public.question_options, public.questionnaire_translations, public.questionnaire_revisions, public.client_submissions, public.client_answers, public.project_versions, public.version_changes, public.expectation_interpretations, public.alignment_conflicts, public.proposed_resolutions, public.approval_records, public.notifications, public.activity_history, public.project_resources TO authenticated;
GRANT UPDATE(full_name,business_name,default_language) ON public.freelancer_profiles TO authenticated;
GRANT INSERT, UPDATE ON public.clients TO authenticated;
GRANT INSERT (freelancer_id,client_id,name,description,original_request), UPDATE(client_id,name,description,status,archived_at,completed_at) ON public.projects TO authenticated;
GRANT UPDATE(is_read) ON public.notifications TO authenticated;
GRANT UPDATE(label,is_completed,display_order) ON public.deliverables TO authenticated;
NOTIFY pgrst, 'reload schema';

CREATE INDEX ON public.projects(latest_analysis_id);
CREATE INDEX ON public.ai_analyses(client_request_id);
CREATE INDEX ON public.requirements(analysis_id);
CREATE INDEX ON public.deliverables(analysis_id);
CREATE INDEX ON public.questionnaires(analysis_id);
CREATE INDEX ON public.questionnaire_translations(questionnaire_id);
CREATE INDEX ON public.questionnaire_revisions(published_by_freelancer_id);
CREATE INDEX ON public.questionnaire_share_links(questionnaire_id);
CREATE INDEX ON public.questionnaire_share_links(revision_id);
CREATE INDEX ON public.questionnaire_share_links(guest_session_id);
CREATE INDEX ON public.client_submissions(questionnaire_id);
CREATE INDEX ON public.client_submissions(revision_id);
CREATE INDEX ON public.client_submissions(reviewed_by_freelancer_id);
CREATE INDEX ON public.project_versions(previous_version_id);
CREATE INDEX ON public.expectation_interpretations(project_id);
CREATE INDEX ON public.expectation_interpretations(version_id);
CREATE INDEX ON public.alignment_conflicts(project_id);
CREATE INDEX ON public.alignment_conflicts(interpretation_id);
CREATE INDEX ON public.proposed_resolutions(conflict_id);
CREATE INDEX ON public.proposed_resolutions(project_id);
CREATE INDEX ON public.approval_records(version_id);
CREATE INDEX ON public.approval_records(resolution_id);
CREATE INDEX ON public.notifications(project_id);
CREATE INDEX ON public.project_resources(project_id);