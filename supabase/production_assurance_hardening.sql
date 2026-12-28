-- Preserve existing public projection contracts while locating elevated lookups in the private schema.
-- The original projections intentionally publish a limited set of fields; do not grant access to their source tables.
create function club_ops.assured_club_identity() returns table(info jsonb) language sql stable security definer set search_path='' as $projection$
 SELECT info
   FROM club_ops.identity;
$projection$;
revoke all on function club_ops.assured_club_identity() from public,anon,authenticated,service_role;
grant execute on function club_ops.assured_club_identity() to anon,authenticated,service_role;
create or replace view public.club_identity with (security_invoker=true,security_barrier=true) as select * from club_ops.assured_club_identity();
create function club_ops.assured_member_directory() returns table(id uuid, full_name text, avatar_url text, bio text, occupation text, join_date date, role text, membership_status text, recorded_payment numeric, club_participation bigint, years_in_club integer, membership_number text, club_position text) language sql stable security definer set search_path='' as $projection$
 SELECT id,
    full_name,
        CASE
            WHEN share_avatar THEN avatar_url
            ELSE NULL::text
        END AS avatar_url,
        CASE
            WHEN share_bio THEN bio
            ELSE NULL::text
        END AS bio,
        CASE
            WHEN share_occupation THEN occupation
            ELSE NULL::text
        END AS occupation,
    join_date,
    role,
    membership_status,
    ( SELECT COALESCE(sum(c.amount), 0::numeric) AS "coalesce"
           FROM public.contributions c
          WHERE c.user_id = p.id AND c.status = 'Paid'::text) AS recorded_payment,
    ( SELECT count(*) AS count
           FROM public.member_progress m
          WHERE m.member_id = p.id AND (m.entry_type = ANY (ARRAY['attendance'::text, 'meeting'::text, 'project'::text, 'community_service'::text]))) AS club_participation,
    GREATEST(0, EXTRACT(year FROM age(CURRENT_DATE::timestamp with time zone, join_date::timestamp with time zone))::integer) AS years_in_club,
    membership_number,
        CASE
            WHEN id = (( SELECT c.secretary
               FROM public.finance_control c
              WHERE c.singleton)) THEN 'Financial Secretary'::text
            ELSE COALESCE(( SELECT o.office
               FROM club_ops.officers o
              WHERE o.person = p.id), 'Members*'::text)
        END AS club_position
   FROM public.profiles p
  WHERE public.finance_allowed() AND (membership_status = ANY (ARRAY['Active'::text, 'Dues Paid'::text]));
$projection$;
revoke all on function club_ops.assured_member_directory() from public,anon,authenticated,service_role;
grant execute on function club_ops.assured_member_directory() to authenticated,service_role;
create or replace view public.member_directory with (security_invoker=true,security_barrier=true) as select * from club_ops.assured_member_directory();
create function club_ops.assured_member_shared_contributions() returns table(id uuid, member_id uuid, title text, amount numeric, status text, date date) language sql stable security definer set search_path='' as $projection$
 SELECT c.id,
    c.user_id AS member_id,
    c.title,
    c.amount,
    c.status,
    COALESCE(c.date, c.created_at::date) AS date
   FROM public.contributions c
     JOIN public.profiles p ON p.id = c.user_id
  WHERE public.finance_allowed() AND (p.membership_status = ANY (ARRAY['Active'::text, 'Dues Paid'::text]));
$projection$;
revoke all on function club_ops.assured_member_shared_contributions() from public,anon,authenticated,service_role;
grant execute on function club_ops.assured_member_shared_contributions() to authenticated,service_role;
create or replace view public.member_shared_contributions with (security_invoker=true,security_barrier=true) as select id,member_id,title,amount::numeric(14,2) as amount,status,date from club_ops.assured_member_shared_contributions();
create function club_ops.assured_member_shared_progress() returns table(id uuid, member_id uuid, entry_type text, title text, description text, occurred_on date) language sql stable security definer set search_path='' as $projection$
 SELECT m.id,
    m.member_id,
    m.entry_type,
    m.title,
    NULL::text AS description,
    m.occurred_on
   FROM public.member_progress m
     JOIN public.profiles p ON p.id = m.member_id
  WHERE public.finance_allowed() AND (p.membership_status = ANY (ARRAY['Active'::text, 'Dues Paid'::text])) AND (m.entry_type = ANY (ARRAY['meeting'::text, 'attendance'::text, 'project'::text, 'community_service'::text]));
$projection$;
revoke all on function club_ops.assured_member_shared_progress() from public,anon,authenticated,service_role;
grant execute on function club_ops.assured_member_shared_progress() to authenticated,service_role;
create or replace view public.member_shared_progress with (security_invoker=true,security_barrier=true) as select * from club_ops.assured_member_shared_progress();
-- Trigger entry points are not RPCs; runtime trigger execution does not require caller EXECUTE.
revoke execute on function public.audit_admin_table_change(),public.delete_club_content_notifications(),public.delete_rsvp_change_notification(),public.handle_new_user(),public.notify_admins_of_rsvp_change(),public.protect_action_fields(),public.protect_profile_privileges(),public.rls_auto_enable() from public,anon,authenticated;
-- Retain service/verified administrator callers of these guarded functions.
revoke execute on function public.mark_notifications_emailed(uuid[]),public.reset_club_notification(text,uuid,text,text,text),public.record_member_progress(uuid,text,text,text,numeric,text,date),public.update_member_progress_status(uuid,text) from public,anon;
grant execute on function public.mark_notifications_emailed(uuid[]),public.reset_club_notification(text,uuid,text,text,text),public.record_member_progress(uuid,text,text,text,numeric,text,date),public.update_member_progress_status(uuid,text) to authenticated,service_role;
alter function club_ops.archive_only() set search_path='';
alter policy meeting_actions_read on public.club_meeting_actions using (public.club_meeting_document_allowed(meeting_id) or (assignee=(select auth.uid()) and (select public.finance_allowed()) and public.club_meeting_content_allowed(meeting_id)));
create index if not exists operational_register_actor_idx on club_ops.operational_register(actor);
create index if not exists operational_register_holder_idx on club_ops.operational_register(holder);
