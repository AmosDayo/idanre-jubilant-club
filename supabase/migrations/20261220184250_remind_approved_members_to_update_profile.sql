CREATE OR REPLACE FUNCTION public.club_membership_notice()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF OLD.membership_status = 'Pending'
    AND NEW.membership_status IN ('Active', 'Dues Paid')
    AND NEW.role = 'member'
  THEN
    INSERT INTO public.notifications (user_id, type, related_id, title, body, href)
    VALUES (
      NEW.id,
      'announcement',
      md5('welcome-' || NEW.id::text)::uuid,
      'Welcome! Please update your profile',
      'Your membership has been approved. Open Profile Settings to review your details and fill in anything missing.',
      '/dashboard/settings'
    )
    ON CONFLICT (user_id, type, related_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$function$;
