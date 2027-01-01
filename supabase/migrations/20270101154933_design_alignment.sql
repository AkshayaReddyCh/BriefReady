-- Additive only. One frozen offer per functional version; writes only via the locked RPC.
begin;
create table public.design_rounds (
 project_id uuid not null,
 version integer not null check(version > 0),
 link_id uuid,
 questionnaire_id uuid,
 revision_id uuid,
 offered jsonb not null default '[]' check(jsonb_typeof(offered)='array' and jsonb_array_length(offered)<=12),
 preferences jsonb check(jsonb_typeof(preferences)='object'),
 proposal jsonb check(jsonb_typeof(proposal)='object'),
 history jsonb not null default '[]' check(jsonb_typeof(history)='array'),
 status text not null check(status in ('not_applicable','awaiting_preferences','preferences_received',
   'awaiting_approval','one_approved','rejected','agreed')),
 revision integer not null default 0 check(revision>=0),
 digest text unique check(digest ~ '^[0-9a-f]{64}$'),
 recipient text,
 principal uuid,
 expires_at timestamptz,
 created_at timestamptz not null default now(),
 primary key(project_id,version),
 foreign key(project_id,version) references public.project_versions(project_id,version_number) on delete cascade,
 foreign key(link_id,questionnaire_id,revision_id,project_id)
   references public.questionnaire_share_links(id,questionnaire_id,revision_id,project_id) on delete cascade,
 check((link_id is null)=(status='not_applicable')),
 check((link_id is null)=(revision_id is null) and (link_id is null)=(questionnaire_id is null)),
 check((proposal is null)=(revision=0) and revision=jsonb_array_length(history)+case when proposal is null then 0 else 1 end),
 check((preferences is null)=(status in ('not_applicable','awaiting_preferences'))),
 check((revision=0)=(status in ('not_applicable','awaiting_preferences','preferences_received'))),
 check(digest is null or (recipient is not null and principal is not null and expires_at is not null))
);
create index design_rounds_link_idx on public.design_rounds(link_id);
alter table public.design_rounds enable row level security;
revoke all on public.design_rounds from public,anon,authenticated,service_role;

create function public.design_action(p_id uuid,p_owner uuid,p_guest uuid,p_digest text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 op text:=p_data->>'action'; v integer:=(p_data->>'version')::integer;
 p public.projects; d public.design_rounds; l public.questionnaire_share_links;
 guest uuid; deadline timestamptz; side text:='freelancer'; actor text:='freelancer';
 msg text; result jsonb; proposal jsonb; recipient_email text; prior text;
 cap boolean:=p_digest is not null; questionnaire boolean:=op in ('open','preferences');
begin
 if num_nonnulls(p_owner,p_guest,p_digest)<>1 or op is null then return '{"error":404}'; end if;
 if op='dashboard' and p_owner is not null then
   with latest as (
     select distinct on (pr.id) pr.id,pr.updated_at,pr.status as lifecycle,
       case when dr.version=pr.current_version_number or dr.status='not_applicable' then dr.status
         when dr.version is null then 'not_started' else 'review_required' end as visual
     from public.projects pr left join public.design_rounds dr on dr.project_id=pr.id
     where pr.freelancer_id=p_owner order by pr.id,dr.version desc
   )
   select jsonb_build_object(
     'pending',count(*) filter(where lifecycle='Active' and visual not in ('not_started','agreed','not_applicable')),
     'statuses',coalesce(jsonb_object_agg(id::text,visual),'{}'::jsonb))
     into result from latest;
   return result;
 end if;
 -- Lock in the same order as revocation and transfer. Resolve public project IDs internally.
 if cap then
   side:='client'; actor:='client';
   if questionnaire then
     select * into l from public.questionnaire_share_links where token_digest=p_digest for update;
     if not found then return '{"error":404}'; end if;
     p_id:=l.project_id;
   elsif op in ('read','approve','reject') then
     select project_id into p_id from public.design_rounds where digest=p_digest;
     if not found then return '{"error":404}'; end if;
   else return '{"error":404}';
   end if;
   select guest_session_id into guest from public.projects where id=p_id;
 else
   if questionnaire then return '{"error":404}'; end if;
   guest:=p_guest;
   if guest is not null then actor:='guest'; end if;
   if op='offer' then
     select * into l from public.questionnaire_share_links where id=(p_data->>'link_id')::uuid and project_id=p_id for update;
     if not found then return '{"error":404}'; end if;
   end if;
 end if;
 if guest is not null then
   select expires_at into deadline from public.guest_sessions where id=guest and status='active'
     and expires_at>clock_timestamp() for share;
   if not found then return '{"error":410}'; end if;
 end if;
 select * into p from public.projects where id=p_id for update;
 if not found or guest is distinct from p.guest_session_id or
    (not cap and p.freelancer_id is distinct from p_owner) then return '{"error":404}'; end if;
 if (cap or op<>'read') and (p.status<>'Active' or deadline<=clock_timestamp()) then return '{"error":410}'; end if;
 if cap then v:=p.current_version_number; end if;
 if v is null or (op<>'read' and v<>p.current_version_number) then return '{"error":409}'; end if;
 if not exists(select 1 from public.project_versions where project_id=p_id and version_number=v) then
   return '{"error":404}';
 end if;
 select * into d from public.design_rounds where project_id=p_id and version=v for update;
 if questionnaire or op='offer' then
   if l.status<>'Pending' or l.revoked_at is not null or l.expires_at<=clock_timestamp()
     or l.guest_session_id is distinct from guest or not exists(select from public.questionnaires
        where id=l.questionnaire_id and analysis_id=p.latest_analysis_id and project_id=p_id)
     then return '{"error":410}'; end if;
   if questionnaire and d.link_id is distinct from l.id then return '{"error":404}'; end if;
 elsif cap then
   if d.digest is distinct from p_digest or d.expires_at<=clock_timestamp()
      or d.principal is distinct from coalesce(guest,p.client_id)
      or (guest is null and not exists(select from public.clients where id=p.client_id
        and freelancer_id=p.freelancer_id and lower(trim(email))=d.recipient))
      then return '{"error":410}'; end if;
 end if;
 if op='reuse' then
   if d.project_id is not null then return '{"error":409}'; end if;
   -- Carry only the immutable client response and its original revision. Never copy consent.
   insert into public.design_rounds(project_id,version,link_id,questionnaire_id,revision_id,
     offered,preferences,status)
    select project_id,v,link_id,questionnaire_id,revision_id,offered,preferences,'preferences_received'
    from public.design_rounds where project_id=p_id and version=(
     select max(version) from public.design_rounds where project_id=p_id and version<v
    ) and preferences is not null returning * into d;
   if not found then return '{"error":409}'; end if;
   msg:='Previous visual preferences retained for a new review';
 elsif op='offer' and d.status='awaiting_preferences' and d.link_id<>l.id then
   -- An expired, revoked or submitted questionnaire cannot collect new preferences.
   if exists(select from public.questionnaire_share_links where id=d.link_id and status='Pending'
     and revoked_at is null and expires_at>clock_timestamp()) then return '{"error":409}'; end if;
   update public.design_rounds set link_id=l.id,questionnaire_id=l.questionnaire_id,
     revision_id=l.revision_id,offered=p_data->'offered'
     where project_id=p_id and version=v returning * into d;
   msg:='Visual references offered on a new questionnaire';
 elsif op in ('skip','offer') then
   if d.project_id is not null then return '{"error":409}'; end if;
   insert into public.design_rounds(project_id,version,link_id,questionnaire_id,revision_id,offered,status)
    values(p_id,v,l.id,l.questionnaire_id,l.revision_id,coalesce(p_data->'offered','[]'),
      case when op='skip' then 'not_applicable' else 'awaiting_preferences' end)
    returning * into d;
   msg:=case when op='skip' then 'Design alignment not applicable' else 'Visual references offered' end;
 elsif d.project_id is null then
   if op<>'read' or cap then return '{"error":409}'; end if;
   select status into prior from public.design_rounds where project_id=p_id and version<v order by version desc limit 1;
   return jsonb_build_object('version',v,'status',case when prior='not_applicable' then prior
     when prior is null then 'not_started' else 'review_required' end,
     'revision',0,'revision_id',null,'offered','[]'::jsonb,'history','[]'::jsonb,'preferences',null,'proposal',null);
 elsif op not in ('open','read') then
   if op<>'preferences' and (p_data->>'revision')::int is distinct from d.revision then return '{"error":409}'; end if;
   if op in ('preferences','propose') and exists(
      select from jsonb_array_elements(p_data->'references') r where not exists(
       select from jsonb_array_elements(d.offered) ref where ref->>'id'=r->>'id' and ref->'version'=r->'version'))
      then return '{"error":422}'; end if;
   if op='preferences' then
     if d.preferences is not null or d.revision_id is distinct from (p_data->>'revision_id')::uuid
       then return '{"error":409}'; end if;
     d.preferences:=p_data-'action'-'revision_id';
     d.status:='preferences_received'; msg:='Visual preferences received';
   elsif op='propose' then
     if d.preferences is null then return '{"error":409}'; end if;
     if d.proposal is not null then d.history:=d.history||jsonb_build_array(d.proposal); end if;
     d.revision:=d.revision+1;
     d.proposal:=(p_data-'action'-'version')||jsonb_build_object('revision',d.revision,
       'votes','{}'::jsonb,'reasons','{}'::jsonb,'created_at',clock_timestamp());
     d.status:='awaiting_approval'; d.digest:=null; d.recipient:=null; d.principal:=null; d.expires_at:=null;
     msg:=case when d.revision>1 then 'Revised visual direction needs renewed approval' else 'Visual direction awaiting review' end;
   elsif op in ('invite','check_invite') then
     if d.status not in ('one_approved','awaiting_approval') or d.proposal->'votes' ? 'client' then return '{"error":409}'; end if;
     recipient_email:=p_data->>'recipient';
     if guest is null and not exists(select from public.clients c join auth.users u on u.id=p_owner
       where c.id=p.client_id and c.freelancer_id=p_owner and lower(trim(c.email))=recipient_email
       and lower(u.email)<>recipient_email) then return '{"error":409}'; end if;
     if d.recipient is not null and d.recipient<>recipient_email then return '{"error":409}'; end if;
     if op='check_invite' then return jsonb_build_object('expires_at',least(clock_timestamp()+interval '48 hours',deadline)); end if;
     if d.digest is null then msg:='Visual approval requested'; end if;
     d.digest:=p_data->>'digest'; d.recipient:=recipient_email; d.principal:=coalesce(guest,p.client_id);
     d.expires_at:=least((p_data->>'expires_at')::timestamptz,deadline,clock_timestamp()+interval '48 hours');
   elsif op='revoke' then
     if d.digest is null then return '{"error":409}'; end if;
     d.digest:=null; msg:='Visual approval link revoked';
   elsif op in ('approve','reject') then
     if d.status not in ('awaiting_approval','one_approved') or d.proposal->'votes' ? side then return '{"error":409}'; end if;
     proposal:=jsonb_set(d.proposal,array['votes',side],to_jsonb(op));
     proposal:=jsonb_set(proposal,array['reasons',side],to_jsonb(coalesce(p_data->>'reason','')));
     proposal:=proposal||jsonb_build_object(side||'_voted_at',clock_timestamp());
     d.proposal:=proposal;
     if op='reject' then d.status:='rejected'; msg:='Visual direction rejected';
     elsif proposal->'votes' @> '{"client":"approve","freelancer":"approve"}' then
       d.status:='agreed'; msg:='Visual direction mutually agreed';
     else d.status:='one_approved'; msg:='One party approved the visual direction'; end if;
   else return '{"error":422}';
   end if;
   update public.design_rounds set preferences=d.preferences,proposal=d.proposal,history=d.history,
     revision=d.revision,status=d.status,digest=d.digest,recipient=d.recipient,principal=d.principal,
     expires_at=d.expires_at where project_id=p_id and version=v;
 end if;
 if msg is not null then
   insert into public.activity_history(project_id,actor_role,event_type,description,metadata)
    values(p_id,actor,'design_'||op,msg,jsonb_build_object('version',v,'revision',d.revision));
   insert into public.notifications(project_id,freelancer_id,event_type,title,message,metadata)
    values(p_id,p.freelancer_id,'design_'||op,msg,msg,jsonb_build_object('version',v,'revision',d.revision,'status',d.status));
 end if;
 result:=jsonb_build_object('revision_id',d.revision_id,'offered',d.offered,'preferences',d.preferences);
 if questionnaire then return result; end if;
 result:=result||jsonb_build_object('version',v,'status',d.status,'revision',d.revision);
 if cap then return result||jsonb_build_object('proposal',d.proposal-'feasibility'); end if;
 return result||jsonb_build_object('history',d.history,'proposal',d.proposal);
end;
$$;
revoke all on function public.design_action(uuid,uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.design_action(uuid,uuid,uuid,text,jsonb) to service_role;
commit;
