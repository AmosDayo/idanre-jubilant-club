
create function public.club_assign_meeting_actions(p_meeting uuid,p_items jsonb) returns integer language plpgsql security definer set search_path='' as $$
declare item jsonb; n integer:=0;
begin
 if not coalesce(public.club_meeting_document_allowed(p_meeting),false) then raise exception 'Verified officer required';end if;
 if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 30 then raise exception 'Select one to thirty approved actions';end if;
 for item in select value from jsonb_array_elements(p_items) loop
  perform public.club_assign_meeting_action(p_meeting,(item->>'assignee')::uuid,item->>'task',nullif(item->>'due_date','')::date);
  n:=n+1;
 end loop;
 return n;
end $$;
revoke all on function public.club_assign_meeting_actions(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.club_assign_meeting_actions(uuid,jsonb) to authenticated;
create or replace function public.club_update_meeting_action(p_id uuid,p_status text) returns void language plpgsql security definer set search_path='' as $$
declare row public.club_meeting_actions;
begin
 select * into row from public.club_meeting_actions where id=p_id for update;
 if not found or p_status not in ('Completed','Cancelled','Pending') then raise exception 'Invalid action';end if;
 if not coalesce(public.club_meeting_document_allowed(row.meeting_id),false) and not coalesce(row.assignee=auth.uid() and public.finance_allowed() and row.status='Pending' and p_status='Completed',false) then raise exception 'Action unavailable';end if;
 update public.club_meeting_actions set status=p_status,completed_at=case when p_status='Completed' then now() else null end where id=p_id;
 insert into club_ops.history(actor,action,subject) values(auth.uid(),'Meeting action '||p_status,p_id::text);
end $$;
