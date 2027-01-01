-- Migration 0001: Core ownership, guest sessions, clients, projects, and client requests

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

-- 1. Freelancer profiles (1:1 with Supabase Auth users)
CREATE TABLE IF NOT EXISTS public.freelancer_profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    full_name TEXT NOT NULL DEFAULT '',
    business_name TEXT NOT NULL DEFAULT '',
    default_language TEXT NOT NULL DEFAULT 'en'
        CHECK (default_language IN ('en', 'te', 'hi', 'mr', 'kn')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_freelancer_profiles_updated_at
    BEFORE UPDATE ON public.freelancer_profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Guest sessions (ephemeral, high-entropy digest only, configurable TTL default 72h)
CREATE TABLE IF NOT EXISTS public.guest_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    token_digest TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'expired', 'revoked')),
    expires_at TIMESTAMPTZ NOT NULL,
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_guest_sessions_expires_at
    ON public.guest_sessions(expires_at)
    WHERE status = 'active';

CREATE TRIGGER trg_guest_sessions_updated_at
    BEFORE UPDATE ON public.guest_sessions
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Clients (owned by freelancer)
CREATE TABLE IF NOT EXISTS public.clients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    freelancer_id UUID NOT NULL REFERENCES public.freelancer_profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    company TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    archived_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_clients_freelancer_id
    ON public.clients(freelancer_id);

CREATE TRIGGER trg_clients_updated_at
    BEFORE UPDATE ON public.clients
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Projects (owned either by freelancer+client OR by ephemeral guest_session)
CREATE TABLE IF NOT EXISTS public.projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    freelancer_id UUID REFERENCES public.freelancer_profiles(id) ON DELETE CASCADE,
    client_id UUID,
    guest_session_id UUID REFERENCES public.guest_sessions(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    description TEXT NOT NULL DEFAULT '',
    original_request TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Active'
        CHECK (status IN ('Active', 'Completed', 'Archived')),
    current_version_number INTEGER NOT NULL DEFAULT 1 CHECK (current_version_number >= 1),
    latest_analysis_id UUID,
    questionnaire_status TEXT NOT NULL DEFAULT 'Draft'
        CHECK (questionnaire_status IN (
            'Draft', 'Pending', 'Client Updated',
            'Review Updated Details', 'Reviewed', 'Needs Clarification'
        )),
    client_response_status TEXT NOT NULL DEFAULT 'None'
        CHECK (client_response_status IN ('None', 'Pending', 'Submitted', 'Reviewed')),
    readiness_metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
    archived_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_project_owner_xor CHECK (
        (freelancer_id IS NOT NULL AND guest_session_id IS NULL)
        OR (freelancer_id IS NULL AND guest_session_id IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_projects_freelancer_id
    ON public.projects(freelancer_id)
    WHERE freelancer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_projects_client_id
    ON public.projects(client_id)
    WHERE client_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_projects_guest_session_id
    ON public.projects(guest_session_id)
    WHERE guest_session_id IS NOT NULL;

CREATE TRIGGER trg_projects_updated_at
    BEFORE UPDATE ON public.projects
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Original & follow-up client requests
CREATE TABLE IF NOT EXISTS public.client_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    source_text TEXT NOT NULL CHECK (length(trim(source_text)) > 0),
    detected_language TEXT NOT NULL DEFAULT 'Unknown',
    source_type TEXT NOT NULL DEFAULT 'initial'
        CHECK (source_type IN ('initial', 'clarification', 'scope_change')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_client_requests_project_id
    ON public.client_requests(project_id, created_at DESC);

ALTER TABLE public.freelancer_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.freelancer_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.freelancer_profiles TO service_role;

ALTER TABLE public.guest_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.guest_sessions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.guest_sessions TO service_role;

ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.clients FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.clients TO service_role;

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.projects FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.projects TO service_role;

ALTER TABLE public.client_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.client_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_requests TO service_role;
ALTER TABLE public.clients ADD UNIQUE(id,freelancer_id);
ALTER TABLE public.projects ADD CHECK (client_id IS NULL OR freelancer_id IS NOT NULL),
 ADD FOREIGN KEY(client_id,freelancer_id) REFERENCES public.clients(id,freelancer_id) ON DELETE CASCADE,
 ADD UNIQUE(id,freelancer_id);
ALTER TABLE public.client_requests ADD UNIQUE(id,project_id);
