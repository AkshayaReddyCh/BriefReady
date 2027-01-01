-- Additive migration. Keep draft JSON separate from immutable published revisions.
alter table public.questionnaires add column draft jsonb not null default '[]';
alter table public.project_versions add column context jsonb not null default '{}',
 add column operation_id uuid, add unique(project_id,operation_id);
alter table public.projects add column brief_edits jsonb not null default '{}';
alter table public.client_submissions add column applied_version integer;
create table public.analysis_reviews(
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects on delete cascade,
 base_analysis uuid, submission_id uuid, payload jsonb not null,
 created_at timestamptz not null default now(),
 foreign key(base_analysis,project_id) references public.ai_analyses(id,project_id) on delete cascade
);
create index on public.analysis_reviews(project_id,created_at);
alter table public.analysis_reviews enable row level security;
revoke all on public.analysis_reviews from public,anon,authenticated;
grant select,insert,delete on public.analysis_reviews to service_role;

-- Authenticate the client side with a separately delivered, expiring capability.
create table public.alignment_access(
 id uuid primary key default gen_random_uuid(),project_id uuid not null references public.projects on delete cascade,
 version_id uuid not null, digest text unique not null, expires_at timestamptz not null,
 recipient text not null, foreign key(version_id,project_id) references public.project_versions(id,project_id) on delete cascade
);
create index on public.alignment_access(project_id,version_id);
alter table public.alignment_access enable row level security;
revoke all on public.alignment_access from public,anon,authenticated;
grant select,insert,delete on public.alignment_access to service_role;
alter table public.expectation_interpretations add column decision text, add unique(version_id,decision);
alter table public.alignment_conflicts add unique(interpretation_id);
alter table public.proposed_resolutions add column rejected boolean not null default false;
-- Keep blind interpretations private until positions_ready sides have answered.
revoke select on public.expectation_interpretations from authenticated;

create function private.log_project_lifecycle() returns trigger language plpgsql set search_path='' as $$
begin
 insert into public.activity_history(project_id,actor_role,event_type,description)
 values(new.id,case when new.freelancer_id is null then 'guest' else 'freelancer' end,
  case when tg_op='INSERT' then 'project_created' else 'project_changed' end,new.name||' ('||new.status||')');
 return new;
end $$;
-- Direct browser roles lack activity insert rights. Only service writes run this trigger.
create trigger log_project_lifecycle after insert or update of name,description,status,client_id on public.projects
 for each row when (current_user='service_role') execute function private.log_project_lifecycle();

create function public.freelancer_dashboard(p_owner uuid) returns jsonb
language sql security invoker set search_path='' as $$
 with owned as (select * from public.projects where freelancer_id=p_owner)
 select jsonb_build_object(
 'clients',(select count(*) from public.clients where freelancer_id=p_owner and archived_at is null),
 'projects',count(*),'completed',count(*) filter(where status='Completed'),
 'progress_percent',(select round(100.0*count(*) filter(where d.is_completed)/nullif(count(*),0))
    from public.deliverables d join owned o on d.project_id=o.id and d.analysis_id=o.latest_analysis_id),
 'missing_resources',(select count(*) from public.project_resources x join owned o on x.project_id=o.id
    where x.is_required and not x.is_received and o.status='Active'),
 'attention',count(*) filter(where status='Active' and (client_response_status='Submitted'
   or exists(select from public.project_resources x where x.project_id=owned.id and x.is_required and not x.is_received)
   or exists(select from public.expectation_interpretations i join public.project_versions v on i.version_id=v.id
     left join public.alignment_conflicts c on c.interpretation_id=i.id where i.project_id=owned.id and v.version_number=owned.current_version_number
     and c.status is distinct from 'Agreed')
   or coalesce((readiness_metrics->>'ready_for_development')::boolean,false)=false)),
 'pending',count(*) filter(where questionnaire_status='Pending'),
 'responses',count(*) filter(where client_response_status='Submitted'),
 'mean_readiness',round(avg((readiness_metrics->>'project_readiness')::numeric)),
 'recent',coalesce((select jsonb_agg(x) from (select id,name,status,updated_at,readiness_metrics from owned order by updated_at desc limit 8)x),'[]'),
 'activity',coalesce((select jsonb_agg(x) from (select a.* from public.activity_history a join owned o on a.project_id=o.id order by a.created_at desc limit 12)x),'[]')
 ) from owned
$$;
revoke all on function public.freelancer_dashboard(uuid) from public,anon,authenticated;
grant execute on function public.freelancer_dashboard(uuid) to service_role;

-- Single temporary workspace per guest, including concurrent create attempts.
create function private.guest_project_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if new.guest_session_id is not null then
  perform from public.guest_sessions where id=new.guest_session_id and status='active' and expires_at>clock_timestamp() for update;
  if not found or exists(select from public.projects where guest_session_id=new.guest_session_id)
  then raise exception 'Guest workspace unavailable'; end if;
 end if;
 return new;
end $$;
create trigger guest_project_guard before insert on public.projects for each row execute function private.guest_project_guard();

create function public.project_write(p_id uuid,p_owner uuid,p_guest uuid,p_action text,p_body jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 p public.projects; q public.questionnaires; r public.analysis_reviews; v public.project_versions;
 a jsonb; f jsonb; item jsonb; aid uuid; req uuid; rid uuid; previous_id uuid; n integer;
 result jsonb; deadline timestamptz; actor text; rev uuid; link public.questionnaire_share_links;
 inherited jsonb; obligations jsonb;
begin
 if (p_owner is null)=(p_guest is null) then raise exception 'Invalid owner'; end if;
 if p_action='revoke' then
    select * into strict link from public.questionnaire_share_links where id=(p_body->>'id')::uuid and project_id=p_id for update;
 end if;
 if p_guest is not null then
   select expires_at into deadline from public.guest_sessions where id=p_guest and status='active' and expires_at>clock_timestamp() for share;
   if not found then raise exception 'Inactive guest'; end if;
 end if;
 select * into p from public.projects where id=p_id and freelancer_id is not distinct from p_owner
    and guest_session_id is not distinct from p_guest for update;
 if not found or p.status<>'Active' then raise exception 'Inactive project'; end if;
 actor:=case when p_owner is null then 'guest' else 'freelancer' end;
 if p_action='review' then
   if p.latest_analysis_id is distinct from (p_body->>'base')::uuid then raise exception 'Stale analysis'; end if;
   if p_body->>'submission' is not null and not exists(select from public.client_submissions
      where project_id=p_id and id=(p_body->>'submission')::uuid and applied_version is null)
      then raise exception 'Invalid submission'; end if;
   insert into public.analysis_reviews(project_id,base_analysis,submission_id,payload)
    values(p_id,p.latest_analysis_id,(p_body->>'submission')::uuid,p_body) returning id into rid;
   return jsonb_build_object('review_id',rid);
 elsif p_action='apply' then
   rid:=(p_body->>'review_id')::uuid;
   select * into v from public.project_versions where project_id=p_id and operation_id=rid;
   if found then return to_jsonb(v); end if;
   select * into r from public.analysis_reviews where id=rid and project_id=p_id;
   if not found or r.base_analysis is distinct from p.latest_analysis_id then raise exception 'Stale review'; end if;
   a:=r.payload->'analysis';
   select id,version_number into previous_id,n from public.project_versions where project_id=p_id order by version_number desc limit 1;
   n:=coalesce(n,0)+1;
   if r.submission_id is not null then
     update public.client_submissions set review_status='Applied',reviewed_at=now(),reviewed_by_freelancer_id=p_owner,applied_version=n
     where id=r.submission_id and project_id=p_id and applied_version is null;
     if not found then raise exception 'Already applied'; end if;
   end if;
   insert into public.client_requests(project_id,source_text,source_type,detected_language)
     values(p_id,a->>'source',case when n=1 then 'initial' when r.submission_id is null then 'scope_change' else 'clarification' end,a->>'language') returning id into req;
   insert into public.ai_analyses(project_id,client_request_id,version_number,mode,model_name,checklist_version,language,
    interpretation,domain,domain_profile,brief,deliverables_summary,explicit_facts,interpretations_and_recommendations,
    exploratory_suggestions,unresolved_decisions,exclusions,suppressed_irrelevant,workflow_steps,metrics,metric_explanations,
    questionnaire_coverage,raw_snapshot,warnings,latency_ms)
   values(p_id,req,n,a->>'mode',a->>'model',a->>'checklist_version',a->>'language',a->>'interpretation',
    a->>'domain',a->>'domain_profile',a->>'brief',a->'deliverables',a->'explicit_facts',a->'interpretations_and_recommendations',
    a->'exploratory_suggestions',a->'unresolved_decisions',a->'exclusions',a->'suppressed_irrelevant',a->'workflow_steps',
    a->'metrics',a#>'{metrics,metrics_breakdown}',(a#>>'{metrics,questionnaire_coverage}')::integer,a,a->'warnings',(a->>'latency_ms')::int)
    returning id into aid;
   for f in select value from jsonb_array_elements(a->'requirements') loop
     insert into public.requirements(analysis_id,project_id,canonical_id,title,status,discovery_category,fact_type,interpretation,
       reason,why_it_matters,consequences,suggested_clarification,priority,blocking,dependencies)
     values(aid,p_id,f->>'id',f->>'title',f->>'status',f->>'discovery_category',f->>'fact_type',f->>'interpretation',
       f->>'reason',f->>'why_it_matters',f->>'consequences',f->>'suggested_clarification',f->>'priority',(f->>'blocking')::boolean,f->'dependencies')
       returning id into req;
     insert into public.requirement_evidence(requirement_id,quote,start_offset,end_offset,evidence_source)
     select req,e->>'quote',(e->>'start_offset')::int,(e->>'end_offset')::int,
       case when (e->>'start_offset')::int>=length(p.original_request) then 'client_clarification' else 'initial_request' end
       from jsonb_array_elements(f->'evidence') e;
   end loop;
   insert into public.deliverables(project_id,analysis_id,label,display_order,is_completed)
    select p_id,aid,d.label,d.i-1,exists(select from public.deliverables x where x.analysis_id=p.latest_analysis_id and x.label=d.label and x.is_completed)
      from jsonb_array_elements_text(a->'deliverables') with ordinality d(label,i);
   -- Carry the actual prior consent reference only for unaffected scope. Never manufacture a vote.
   with prior as (
     select x.key,x.value from public.project_versions old_v,
       lateral jsonb_each(coalesce(old_v.context->'agreements','{}')) x where old_v.id=previous_id
     and not exists(select from public.expectation_interpretations i where i.version_id=previous_id and i.decision=x.key)
     union all
     select i.decision,jsonb_build_object('text',z.proposal_text,'resolution_id',z.id,'revision',z.revision_number)
     from public.expectation_interpretations i join public.alignment_conflicts c on c.interpretation_id=i.id
     join lateral (select * from public.proposed_resolutions where conflict_id=c.id order by revision_number desc limit 1) z on true
     where i.version_id=previous_id and c.status='Agreed' and z.is_mutually_approved
   ) select coalesce(jsonb_object_agg(key,value),'{}') into inherited from prior
     where not (coalesce(r.payload->'affected','[]') ? key)
     and exists(select from jsonb_array_elements(a->'requirements') e where e->>'id'=key);
   select coalesce(jsonb_agg(distinct k),'[]') into obligations from (
      select decision k from public.expectation_interpretations where version_id=previous_id
      union select jsonb_array_elements_text(context->'obligations') from public.project_versions where id=previous_id
   ) items where exists(select from jsonb_array_elements(a->'requirements') e where e->>'id'=k);
   if r.payload->>'freeze'='true' and (obligations='[]' or exists(
     select from jsonb_array_elements_text(obligations) x where not (inherited ? x))) then
     raise exception 'Approval changed';
   end if;
   insert into public.project_versions(project_id,previous_version_id,version_number,label,source_text,brief_snapshot,
      requirements_snapshot,deliverables_snapshot,metrics_snapshot,operation_id,context)
   values(p_id,previous_id,n,r.payload->>'label',a->>'source',a->>'brief',a->'requirements',a->'deliverables',a->'metrics',rid,
     jsonb_build_object('analysis_id',aid,'submission_id',r.submission_id,'edits',p.brief_edits,
     'resources',coalesce((select jsonb_agg(x order by x.id) from public.project_resources x where project_id=p_id),'[]'),
     'sources',r.payload->'sources','journey',r.payload->'journey',
     'agreements',inherited,'obligations',obligations)) returning * into v;
   for item in select value from jsonb_array_elements(r.payload->'changes') loop
     insert into public.version_changes(version_id,change_type,requirement_canonical_id,summary,previous_value,new_value,change_source)
     values(v.id,item->>'kind',item->>'id',item->>'impact',item->'before',item->'after',
     case when n=1 then 'initial_brief' when r.submission_id is null then 'freelancer_edit' else 'client_submission' end);
   end loop;
   update public.projects set latest_analysis_id=aid,current_version_number=n,readiness_metrics=a->'metrics',
     questionnaire_status=case when exists(select from public.client_submissions where project_id=p_id and applied_version is null) then 'Client Updated'
       when exists(select from public.questionnaire_share_links where project_id=p_id and status='Pending' and expires_at>now()) then 'Pending'
       when r.submission_id is not null then 'Reviewed' else 'Draft' end,
     client_response_status=case when exists(select from public.client_submissions where project_id=p_id and applied_version is null) then 'Submitted'
       when r.submission_id is not null then 'Reviewed' else client_response_status end where id=p_id;
   delete from public.analysis_reviews where project_id=p_id;
   result:=to_jsonb(v);
 elsif p_action='draft' then
   if p.latest_analysis_id is null or p.latest_analysis_id is distinct from (p_body->>'analysis_id')::uuid then raise exception 'Missing analysis'; end if;
   if p_body->>'id' is null then
     insert into public.questionnaires(project_id,analysis_id,title,draft)
     values(p_id,p.latest_analysis_id,p_body->>'title',p_body->'questions') returning * into q;
   else
     update public.questionnaires set title=p_body->>'title',draft=p_body->'questions',status='Draft'
     where project_id=p_id and analysis_id=p.latest_analysis_id and id=(p_body->>'id')::uuid and updated_at=(p_body->>'updated_at')::timestamptz returning * into q;
     if not found then raise exception 'Draft changed'; end if;
   end if;
   result:=to_jsonb(q);
 elsif p_action='publish' then
   update public.questionnaires set current_revision_number=current_revision_number+1,status='Published'
   where project_id=p_id and id=(p_body->>'id')::uuid and analysis_id=p.latest_analysis_id
    and updated_at=(p_body->>'updated_at')::timestamptz and jsonb_array_length(draft)>0 returning * into q;
   if not found then raise exception 'Stale questionnaire'; end if;
   insert into public.questionnaire_revisions(questionnaire_id,revision_number,snapshot,published_by_freelancer_id)
    values(q.id,q.current_revision_number,jsonb_build_object('title',q.title,'questions',q.draft),p_owner) returning id into rev;
   insert into public.questionnaire_share_links(questionnaire_id,revision_id,project_id,guest_session_id,token_digest,expires_at)
    values(q.id,rev,p_id,p_guest,p_body->>'digest',least(deadline,now()+make_interval(hours=>(p_body->>'hours')::integer))) returning * into link;
   update public.projects set questionnaire_status='Pending' where id=p_id and client_response_status<>'Submitted';
   result:=to_jsonb(link)-'token_digest';
 elsif p_action='revoke' then
   update public.questionnaire_share_links set status='Revoked',revoked_at=now() where id=link.id and status='Pending';
   if not found then raise exception 'Link unavailable'; end if;
   update public.projects set questionnaire_status='Draft' where id=p_id and questionnaire_status='Pending'
    and not exists(select from public.questionnaire_share_links where project_id=p_id and status='Pending' and expires_at>now());
   result:='{"status":"Revoked"}';
 elsif p_action='brief' then
   update public.projects set brief_edits=p_body where id=p_id;
   result:=p_body;
 elsif p_action='resource' then
   if p_body->>'id' is null then
     insert into public.project_resources(project_id,name,owner_role,is_required,is_received,notes,received_at)
      values(p_id,p_body->>'name',p_body->>'owner_role',(p_body->>'is_required')::bool,(p_body->>'is_received')::bool,p_body->>'notes',
        case when (p_body->>'is_received')::bool then now() end) returning to_jsonb(project_resources) into result;
   else
     update public.project_resources set name=p_body->>'name',owner_role=p_body->>'owner_role',notes=p_body->>'notes',
      is_required=(p_body->>'is_required')::bool,is_received=(p_body->>'is_received')::bool,
      received_at=case when (p_body->>'is_received')::bool then coalesce(received_at,now()) end
      where project_id=p_id and id=(p_body->>'id')::uuid returning to_jsonb(project_resources) into result;
   end if;
 elsif p_action='deliverable' then
   update public.deliverables set is_completed=(p_body->>'done')::boolean
    where project_id=p_id and analysis_id=p.latest_analysis_id and id=(p_body->>'id')::uuid returning to_jsonb(deliverables) into result;
 else raise exception 'Unsupported action'; end if;
 if result is null then raise exception 'Missing record'; end if;
 insert into public.activity_history(project_id,actor_role,event_type,description) values(p_id,actor,p_action,'Project update: '||p_action);
 return result;
end $$;
revoke all on function public.project_write(uuid,uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.project_write(uuid,uuid,uuid,text,jsonb) to service_role;

-- Independent positions. The API supplies either a verified owner or a mailed token digest.
create function public.project_alignment(p_id uuid,p_owner uuid,p_digest text,p_data jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 p public.projects; v public.project_versions; i public.expectation_interpretations;
 c public.alignment_conflicts; r public.proposed_resolutions;
 key_id text:=p_data->>'decision'; op text:=p_data->>'action'; val text:=btrim(p_data->>'text');
 side text; agreed boolean; positions_ready boolean; expected text; severity_value text;
begin
 select * into strict p from public.projects where id=p_id and status='Active' for update;
 select * into strict v from public.project_versions where project_id=p_id and version_number=p.current_version_number;
 if (p_data->>'version')::uuid is distinct from v.id then raise exception 'Wrong version'; end if;
 if p_owner is not null and p_owner=p.freelancer_id and p_digest is null then side:='freelancer';
 elsif p_owner is null and exists(select from public.alignment_access t join public.clients cl on cl.id=p.client_id
   where t.project_id=p_id and t.version_id=v.id and t.digest=p_digest and t.expires_at>now() and lower(cl.email)=t.recipient)
 then side:='client'; else raise exception 'Not authorized'; end if;
 select x->>'priority' into severity_value from jsonb_array_elements(v.requirements_snapshot) x where x->>'id'=key_id;
 if not found then raise exception 'Unknown decision'; end if;
 if op='interpret' then
   if coalesce(val,'')='' then raise exception 'Missing position'; end if;
   insert into public.expectation_interpretations(project_id,version_id,decision) values(p_id,v.id,key_id)
     on conflict(version_id,decision) do nothing;
   update public.expectation_interpretations set
    freelancer_interpretation=case when side='freelancer' then val else freelancer_interpretation end,
    client_interpretation=case when side='client' then val else client_interpretation end,
    freelancer_submitted_at=case when side='freelancer' then now() else freelancer_submitted_at end,
    client_submitted_at=case when side='client' then now() else client_submitted_at end
    where version_id=v.id and decision=key_id and
     (case when side='client' then client_submitted_at else freelancer_submitted_at end) is null;
   if not found then raise exception 'Already submitted'; end if;
 end if;
 select * into i from public.expectation_interpretations where version_id=v.id and decision=key_id;
 positions_ready:=i.freelancer_submitted_at is not null and i.client_submitted_at is not null;
 if not positions_ready then
   if op not in ('read','interpret') then raise exception 'Positions missing'; end if;
   return jsonb_build_object('state','waiting','submitted',case when side='client' then i.client_submitted_at else i.freelancer_submitted_at end is not null);
 end if;
 if op='interpret' then
   expected:=case when lower(regexp_replace(i.freelancer_interpretation,'[[:space:]]+',' ','g'))=
       lower(regexp_replace(i.client_interpretation,'[[:space:]]+',' ','g')) then 'Matching wording' else 'Different interpretations' end;
   insert into public.alignment_conflicts(project_id,interpretation_id,requirement_canonical_id,conflict_summary,freelancer_position,client_position,severity)
   values(p_id,i.id,key_id,expected,i.freelancer_interpretation,i.client_interpretation,severity_value)
   on conflict(interpretation_id) do nothing;
 end if;
 select * into strict c from public.alignment_conflicts where interpretation_id=i.id;
 select * into r from public.proposed_resolutions where conflict_id=c.id order by revision_number desc limit 1;
 if op='propose' then
   if coalesce(val,'')='' or coalesce(r.revision_number,0) is distinct from (p_data->>'revision')::int then raise exception 'Stale proposal'; end if;
   update public.approval_records set status='Invalidated' where resolution_id=r.id and status='Approved';
   insert into public.proposed_resolutions(project_id,conflict_id,proposal_text,revision_number)
    values(p_id,c.id,val,coalesce(r.revision_number,0)+1) returning * into r;
   update public.alignment_conflicts set status='Proposed' where id=c.id;
 elsif op in ('accept','reject') then
   if r.id is null or r.rejected or r.revision_number is distinct from (p_data->>'revision')::int
      or r.is_mutually_approved or exists(select from public.approval_records where resolution_id=r.id and actor_role=side)
    then raise exception 'Invalid approval'; end if;
   agreed:=op='accept';
   if not agreed then update public.approval_records set status='Invalidated' where resolution_id=r.id; end if;
   insert into public.approval_records(project_id,version_id,resolution_id,actor_role,actor_id,scope_item_key,approved_revision,status)
   values(p_id,v.id,r.id,side,p_owner,key_id,r.revision_number,case when agreed then 'Approved' else 'Revoked' end);
   update public.proposed_resolutions set rejected=not agreed,
    freelancer_accepted=agreed and (freelancer_accepted or side='freelancer'),
    client_accepted=agreed and (client_accepted or side='client'),
    freelancer_accepted_at=case when agreed and side='freelancer' then now() else freelancer_accepted_at end,
    client_accepted_at=case when agreed and side='client' then now() else client_accepted_at end
    where id=r.id returning * into r;
   update public.alignment_conflicts set status=case when r.is_mutually_approved then 'Agreed' when r.rejected then 'Open' else 'Proposed' end where id=c.id;
 elsif op not in ('read','interpret') then
   raise exception 'Unsupported alignment action';
 end if;
 if op<>'read' then
   insert into public.activity_history(project_id,actor_role,event_type,description) values(p_id,side,'alignment',key_id||' '||op);
 end if;
 return jsonb_build_object('state',case when r.id is null then 'review' when r.rejected then 'rejected' when r.is_mutually_approved then 'agreed' else 'pending' end,
  'comparison',c.conflict_summary,'freelancer',i.freelancer_interpretation,'client',i.client_interpretation,
  'revision',coalesce(r.revision_number,0),'proposal',r.proposal_text,'freelancer_accepted',r.freelancer_accepted,'client_accepted',r.client_accepted);
end $$;
revoke all on function public.project_alignment(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.project_alignment(uuid,uuid,text,jsonb) to service_role;

-- Purge temporary projects by guest FK only. Transferred rows no longer reference a guest.
create or replace function public.cleanup_expired_guest_sessions() returns integer language plpgsql
security invoker set search_path='' as $$
declare n integer;
begin
 delete from public.analysis_reviews where created_at<now()-interval '24 hours';
 delete from public.alignment_access where expires_at<=now();
 delete from public.guest_sessions where expires_at<=now() or status='revoked';
 get diagnostics n=row_count;
 update public.questionnaire_share_links set status='Expired' where status='Pending' and expires_at<=now();
 update public.projects p set questionnaire_status='Draft' where questionnaire_status='Pending'
 and not exists(select from public.questionnaire_share_links l where l.project_id=p.id and l.status='Pending' and l.expires_at>now());
 return n;
end $$;
notify pgrst,'reload schema';
