-- Additive registers. Existing assignment, case resolution and finance posting remain authoritative.
create table club_ops.operational_register (
 id uuid primary key default gen_random_uuid(),
 scope text not null check(scope in ('project','welfare','term')),
 case_id uuid references club_ops.cases(id) on delete cascade,
 item_id uuid not null,
 role_name text,
 holder uuid references public.profiles(id) on delete cascade,
 actor uuid references public.profiles(id) on delete set null,
 payload jsonb not null check(jsonb_typeof(payload)='object'),
 created_at timestamptz not null default clock_timestamp(),
 check((scope='term' and case_id is null and role_name is not null and holder is not null) or (scope in ('project','welfare') and case_id is not null and role_name is null and holder is null))
);
alter table club_ops.operational_register enable row level security;
revoke all on club_ops.operational_register from public,anon,authenticated,service_role;
create index operational_register_case_idx on club_ops.operational_register(case_id,created_at desc,id);
create index operational_register_term_idx on club_ops.operational_register(role_name,holder,created_at desc,id) where scope='term';
create function public.club_operational_register(p_scope text,p_case uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c club_ops.cases; viewer uuid:=auth.uid();
begin
 if viewer is null or not coalesce(public.finance_allowed(),false) then raise exception 'Access unavailable'; end if;
 if p_scope='term' then
   if not public.is_admin() or p_case is not null then raise exception 'Access unavailable'; end if;
   return coalesce((select jsonb_agg(to_jsonb(r)-'actor' order by r.created_at desc,r.id desc) from club_ops.operational_register r where r.scope='term'),'[]'::jsonb);
 end if;
 select * into c from club_ops.cases where id=p_case;
 if c.id is null or p_scope is null or p_scope not in ('project','welfare') or c.kind is distinct from (case when p_scope='project' then 'Project' else 'Welfare' end) then raise exception 'Access unavailable'; end if;
 if p_scope='welfare' and c.author is distinct from viewer and not (coalesce(auth.jwt()->>'aal'='aal2',false) and (public.is_admin() or coalesce(club_ops.permission_key()='welfare',false))) then raise exception 'Access unavailable'; end if;
 return coalesce((select jsonb_agg(to_jsonb(r)-'actor' order by r.created_at desc,r.id desc) from club_ops.operational_register r where r.scope=p_scope and r.case_id=p_case),'[]'::jsonb);
end; $$;
revoke all on function public.club_operational_register(text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.club_operational_register(text,uuid) to authenticated;

create function public.club_operational_record(p_scope text,p_case uuid,p_payload jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare c club_ops.cases; viewer uuid:=auth.uid(); item uuid; new_id uuid; role_value text; current_holder uuid; title_value text; type_value text; status_value text; due_value date; start_value date; end_value date; note_value text; prior club_ops.operational_register; progress_value integer;
begin
 if viewer is null or not coalesce(public.finance_allowed(),false) or exists(select 1 from club_ops.test_accounts where member=viewer) then raise exception 'Access unavailable'; end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or length(p_payload::text)>5000 then raise exception 'Invalid record'; end if;
 title_value:=btrim(coalesce(p_payload->>'title',''));
 note_value:=btrim(coalesce(p_payload->>'note',''));
 status_value:=p_payload->>'status';
 if p_scope='term' then
   if not public.is_admin() or p_case is not null then raise exception 'Verified administrator required'; end if;
   -- Same lock as appointment changes; term metadata never changes an appointment.
   perform 1 from public.finance_control where singleton is true for update;
   role_value:=p_payload->>'role_name';
   if not exists(select 1 from club_ops.role_catalog where name=role_value and assignable) then raise exception 'Choose an assignable office'; end if;
   if role_value='Financial Secretary' then select secretary into current_holder from public.finance_control where singleton is true;
   else select person into current_holder from club_ops.officers where office=role_value; end if;
   if current_holder is null or current_holder is distinct from nullif(p_payload->>'holder','')::uuid or not exists(select 1 from public.profiles where id=current_holder and membership_status in ('Active','Dues Paid')) or exists(select 1 from club_ops.test_accounts where member=current_holder) then raise exception 'Current active appointment required; refresh the register'; end if;
   start_value:=nullif(p_payload->>'start','')::date;end_value:=nullif(p_payload->>'end','')::date;
   if start_value is null or end_value is null or not isfinite(start_value) or not isfinite(end_value) or start_value<date '1900-01-01' or end_value>date '9999-12-31' or start_value>end_value or status_value is null or status_value not in ('Not started','In progress','Completed') or length(note_value) not between 3 and 1200 then raise exception 'Check dates, handover status and notes'; end if;
   insert into club_ops.operational_register(scope,item_id,role_name,holder,actor,payload) values('term',gen_random_uuid(),role_value,current_holder,viewer,jsonb_build_object('start',start_value,'end',end_value,'status',status_value,'note',note_value)) returning id into new_id;
   return new_id;
 end if;
 select * into c from club_ops.cases where id=p_case for update;
 if c.id is null or p_scope is null or p_scope not in ('project','welfare') or c.kind is distinct from (case when p_scope='project' then 'Project' else 'Welfare' end) or c.stage<>'Open' or exists(select 1 from club_ops.test_accounts where member=c.author) or exists(select 1 from club_ops.test_operational_labels where record_id=c.id) then raise exception 'Open official record required'; end if;
 if p_scope='project' then
   if not coalesce(auth.jwt()->>'aal'='aal2',false) or not (public.is_admin() or coalesce(club_ops.permission_key() in ('secretary','president'),false)) then raise exception 'Verified project publishing officer required'; end if;
   type_value:=p_payload->>'type';
   due_value:=nullif(p_payload->>'due','')::date;
   if type_value is null or type_value not in ('Milestone','Risk','Issue','Progress') or status_value is null or status_value not in ('Open','In progress','Completed','Mitigated','Closed') or length(title_value) not between 3 and 120 or length(note_value) not between 3 and 1200 or (due_value is not null and (not isfinite(due_value) or due_value not between date '1900-01-01' and date '9999-12-31')) then raise exception 'Check project record'; end if;
   if type_value='Progress' then
     progress_value:=nullif(p_payload->>'progress','')::integer;
     if progress_value is null or progress_value not between 0 and 100 then raise exception 'Progress must be 0–100'; end if;
   end if;
   item:=nullif(p_payload->>'item','')::uuid;
   if item is not null then
     select * into prior from club_ops.operational_register where scope='project' and case_id=p_case and item_id=item order by created_at desc,id desc limit 1;
     if prior.id is null or prior.payload->>'type' is distinct from type_value or prior.id is distinct from nullif(p_payload->>'previous','')::uuid then raise exception 'Record changed; refresh and try again'; end if;
   else item:=gen_random_uuid(); end if;
   insert into club_ops.operational_register(scope,case_id,item_id,actor,payload) values('project',p_case,item,viewer,jsonb_build_object('type',type_value,'title',title_value,'status',status_value,'due',due_value,'note',note_value,'progress',progress_value)) returning id into new_id;
 elsif p_scope='welfare' then
   if c.author is distinct from viewer and not (coalesce(auth.jwt()->>'aal'='aal2',false) and (public.is_admin() or coalesce(club_ops.permission_key()='welfare',false))) then raise exception 'Access unavailable'; end if;
   if length(note_value) not between 3 and 1200 then raise exception 'Enter a follow-up note'; end if;
   insert into club_ops.operational_register(scope,case_id,item_id,actor,payload) values('welfare',p_case,gen_random_uuid(),viewer,jsonb_build_object('note',note_value,'source',case when c.author=viewer then 'Requester' else 'Reviewing officer' end)) returning id into new_id;
 else raise exception 'Invalid register'; end if;
 return new_id;
end; $$;
revoke all on function public.club_operational_record(text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.club_operational_record(text,uuid,jsonb) to authenticated;
comment on table club_ops.operational_register is 'Append-only operational planning and follow-up records. No appointment or financial posting authority.';
