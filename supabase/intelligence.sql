create extension if not exists vector with schema extensions;
create table club_ops.sources(
 id uuid primary key default gen_random_uuid(), title text not null check(length(trim(title)) between 3 and 150),
 kind text not null check(kind in ('Constitution','Minutes','Policy','History','Financial report','FAQ','Terminology','Website','Project','Welfare','Election')),
 audience text not null check(audience in ('Public','Members','Admin','Financial Secretary','President','Auditor','Treasurer','Welfare Officer')),
 body text not null check(length(trim(body)) between 10 and 120000), file_path text,
 created timestamptz default now(), approved timestamptz, archived timestamptz, editor uuid default auth.uid(), approver uuid, replaces uuid references club_ops.sources(id));
create table club_ops.passages(source_id uuid references club_ops.sources(id),part int,content text not null,embedding extensions.vector(384),primary key(source_id,part));
create table club_ops.usage_daily(day date default current_date,topic text,metric text,n bigint default 1,primary key(day,topic,metric));
revoke all on club_ops.sources,club_ops.passages,club_ops.usage_daily from public,anon,authenticated;
create table public.jubilant_history(
 owner uuid default auth.uid() not null references public.profiles(id) on delete cascade,
 thread uuid not null, mode text not null check(mode in ('club','general')), turns jsonb not null check(jsonb_typeof(turns)='array' and octet_length(turns::text)<180000),
 changed timestamptz default now(), primary key(owner,thread,mode));
alter table public.jubilant_history enable row level security;
revoke all on public.jubilant_history from public,anon,authenticated;
grant select,insert,update,delete on public.jubilant_history to authenticated;
create policy own_chats on public.jubilant_history for all to authenticated using(owner=(select auth.uid()) and (select public.finance_allowed())) with check(owner=(select auth.uid()) and (select public.finance_allowed()));
insert into storage.buckets(id,name,public,file_size_limit) values('ijc-knowledge','ijc-knowledge',false,5242880);
create policy knowledge_upload on storage.objects for insert to authenticated with check(bucket_id='ijc-knowledge' and public.is_admin() and auth.jwt()->>'aal'='aal2');
create policy knowledge_read on storage.objects for select to authenticated using(bucket_id='ijc-knowledge' and public.is_admin() and auth.jwt()->>'aal'='aal2');
create function club_ops.can_read_source(a text) returns boolean language sql stable security definer set search_path='' as $$
 select a='Public' or (public.finance_allowed() and (a='Members' or club_ops.office()='Admin' or (a=club_ops.office() and auth.jwt()->>'aal'='aal2')))
$$;
create function public.jubilant_source(doc uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('title',title,'kind',kind,'body',body,'approved',approved) from club_ops.sources where id=doc and approved is not null and archived is null and club_ops.can_read_source(audience)
$$;
create function public.jubilant_search(phrase text, vec text default null) returns jsonb language sql stable security definer set search_path=pg_catalog,extensions as $$
 with words as (select distinct word from regexp_split_to_table(lower(left(phrase,1500)),'[^[:alnum:]]+') word where length(word)>2 and word<>all(array['the','and','can','how','what','does','are','this','that','for','our','club','from','who','when','with','about','tell','your','please','have','has','what','was','say','says','which','where','why','membership','member','members'])),
 matches as (
 select s.id,s.title,s.kind,s.approved,p.part,p.content,
 (select count(*) from words where strpos(lower(s.title||' '||p.content),word)>0) hits,
 coalesce(1-(p.embedding <=> vec::extensions.vector(384)),0) similarity
 from club_ops.sources s join club_ops.passages p on p.source_id=s.id
 where s.approved is not null and s.archived is null and club_ops.can_read_source(s.audience))
 select coalesce(jsonb_agg(to_jsonb(m)),'[]') from (select * from matches where hits>=greatest(1,least(2,(select count(*) from words))) or (hits>0 and similarity>0.84) or similarity>0.91 order by hits desc,similarity desc,approved desc,part limit 4) m
$$;
create function public.jubilant_manage(action text, payload jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare d club_ops.sources; entry jsonb; old_id uuid;
begin
 if public.is_admin() is not true or (auth.jwt()->>'aal') is distinct from 'aal2' then raise exception 'Verified admin required';end if;
 if action='list' then return jsonb_build_object('sources',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'title',s.title,'approved',s.approved,'archived',s.archived,'kind',s.kind,'audience',s.audience,'created',s.created,'total',(select count(*) from club_ops.passages where source_id=s.id),'embedded',(select count(embedding) from club_ops.passages where source_id=s.id)) order by s.created desc) from club_ops.sources s),'[]'),'usage',coalesce((select jsonb_agg(u) from (select topic,metric,sum(n) n from club_ops.usage_daily where day>=current_date-29 group by topic,metric) u),'[]'));end if;
 if action='draft' then
 insert into club_ops.sources(title,kind,audience,body,file_path,replaces) values(trim(payload->>'title'),payload->>'kind',payload->>'audience',trim(payload->>'body'),payload->>'file_path',(payload->>'replaces')::uuid) returning * into d;
 insert into club_ops.passages(source_id,part,content) select d.id,i+1,substring(d.body from 1+i*800 for 960) from generate_series(0,(length(d.body)-1)/800) i;
 return to_jsonb(d.id);
 end if;
 select * into strict d from club_ops.sources where id=(payload->>'id')::uuid for update;
 if action='read' then return to_jsonb(d); end if;
 if action='archive' then update club_ops.sources set archived=now() where id=d.id;
 elsif action='approve' and d.archived is null and d.approved is null then
 if d.replaces is not null then
 update club_ops.sources set archived=now() where id=d.replaces and archived is null returning id into old_id;
 if old_id is null then raise exception 'This source has already changed';end if;
 end if;
 update club_ops.sources set approved=now(),approver=auth.uid() where id=d.id;
 elsif action='queue' and d.archived is null then
 return coalesce((select jsonb_agg(r) from (select part,content from club_ops.passages where source_id=d.id and embedding is null order by part limit 4) r),'[]');
 elsif action='index' and d.archived is null then
 for entry in select * from jsonb_array_elements(payload->'vectors') loop
 update club_ops.passages set embedding=(entry->>'embedding')::extensions.vector(384) where source_id=d.id and part=(entry->>'part')::int;
 end loop;
 else raise exception 'Invalid action';end if;
 return 'true';
end $$;
create function public.jubilant_metric(subject text,event_name text) returns void language plpgsql security definer set search_path='' as $$
begin
 if subject in ('Finance','Governance','Membership','Meetings','Projects','Welfare','General','Public','Other','Elections','Documents') and event_name in ('question','gap','helpful','unhelpful','conversation','limit','unavailable','model') then
 insert into club_ops.usage_daily(topic,metric) values(subject,event_name) on conflict(day,topic,metric) do update set n=club_ops.usage_daily.n+1;
 end if;
end $$;
revoke execute on function public.jubilant_manage(text,jsonb),public.jubilant_metric(text,text),public.jubilant_source(uuid),public.jubilant_search(text,text) from public,anon;
grant execute on function public.jubilant_manage(text,jsonb) to authenticated;
grant execute on function public.jubilant_metric(text,text),public.jubilant_source(uuid),public.jubilant_search(text,text) to authenticated,anon;
