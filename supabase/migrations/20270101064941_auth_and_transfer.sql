-- Bootstrap only confirmed accounts. The trigger runs as its migration owner.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create function private.briefready_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    insert into public.freelancer_profiles(id,email) values(new.id,new.email)
    on conflict (id) do nothing;
    return new;
end;
$$;
revoke all on function private.briefready_profile() from public, anon, authenticated;
create trigger briefready_profile after insert or update of email_confirmed_at, last_sign_in_at
on auth.users for each row
when (new.email_confirmed_at is not null and new.email is not null and not new.is_anonymous)
execute function private.briefready_profile();

create function private.briefready_session_active(owner_id uuid, sid uuid)
returns boolean language sql security definer set search_path = '' as $$
    select exists(select from auth.sessions s join auth.users u on u.id=s.user_id
        where s.id=sid and s.user_id=owner_id and u.email_confirmed_at is not null
        and not u.is_anonymous and (s.not_after is null or s.not_after>now()));
$$;
revoke all on function private.briefready_session_active(uuid,uuid) from public,anon,authenticated;
grant usage on schema private to service_role;
grant execute on function private.briefready_session_active(uuid,uuid) to service_role;


-- Only the backend may supply the verified JWT subject and session ID.
create function public.transfer_guest_project(p_project uuid, p_owner uuid, p_session uuid, p_digest text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
    guest uuid;
begin
    if not private.briefready_session_active(p_owner,p_session) then return false; end if;
    if not exists(select from public.freelancer_profiles where id=p_owner) then return false; end if;
    -- Check the credential before taking any project locks. Lock existing links before the guest session, matching submission lock order.
    select id into guest from public.guest_sessions where token_digest=p_digest and status='active' and expires_at>clock_timestamp();
    if guest is null or not exists(select from public.projects where id=p_project and guest_session_id=guest and freelancer_id is null and status='Active') then return false; end if;
    perform 1 from public.questionnaire_share_links where project_id=p_project order by id for update;
    select id into guest from public.guest_sessions
    where token_digest=p_digest and status='active' and expires_at>clock_timestamp() for update;
    if guest is null then return false; end if;
    perform 1 from public.projects where id=p_project and guest_session_id=guest
        and freelancer_id is null and status='Active' for update;
    if not found then return false; end if;
    -- Never strand another project when consuming this credential.
    if exists(select from public.projects where guest_session_id=guest and id<>p_project)
        then return false; end if;
    update public.guest_sessions set status='revoked'
        where id=guest and expires_at>clock_timestamp();
    if not found then return false; end if;
    update public.projects set guest_session_id=null, freelancer_id=p_owner where id=p_project;
    update public.questionnaire_share_links set guest_session_id=null,
        status=case when status='Pending' then 'Revoked' else status end,
        revoked_at=case when status='Pending' then now() else revoked_at end
        where project_id=p_project;
    -- Preserve guest notifications and prevent a stale Pending status after link revocation.
    update public.notifications set freelancer_id=p_owner where project_id=p_project and freelancer_id is null;
    update public.projects set questionnaire_status='Draft',
        client_response_status=case when client_response_status='Pending' then 'None' else client_response_status end
        where id=p_project and questionnaire_status='Pending'
          and not exists(select from public.questionnaire_share_links where project_id=p_project and status='Pending');
    return true;
end;
$$;
revoke all on function public.transfer_guest_project(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.transfer_guest_project(uuid,uuid,uuid,text) to service_role;


-- Initialize existing confirmed profiles idempotently.
insert into public.freelancer_profiles(id,email)
select id,email from auth.users where email_confirmed_at is not null and email is not null and not is_anonymous
on conflict (id) do nothing;
notify pgrst, 'reload schema';
