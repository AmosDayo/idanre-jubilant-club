# Idanre Jubilant Club Portal

A premium Next.js + TypeScript + Tailwind CSS starter backed by Supabase Auth and Postgres.

## What's included
- Responsive public landing page with optimized photography, editable content, events, leadership and a community image/video gallery.
- Supabase email/password sign-in and membership account request.
- Role-aware routing to member dashboard or admin panel.
- Member dashboard reads only the current user's profile, contributions and tasks.
- Admin member search/filter, invitation emails, individual member progress pages, role/status management and protected account deletion.
- Authenticated member directory where members can open each other's full profiles, progress, and contribution history.
- Member profiles with avatar upload, editable personal/emergency details and a dues/activity ledger.
- Admin website editor, social link manager, event publisher and gallery media uploader.
- SQL schema with RLS policies for profiles, contributions, progress, site settings, gallery media, events and RSVP records.
- Supabase session refresh middleware.

## Setup
1. Install Node.js 20+ and run `npm install`.
2. Create a Supabase project.
3. In Supabase SQL Editor, run `supabase/schema.sql`. Re-run this script when updating an existing project; additions are designed to be idempotent.
4. Copy `.env.example` to `.env.local`, then fill in the Supabase Project URL and publishable/anon key. Set the production site URL for metadata; social profile links are configured in Admin → Homepage and social links.
5. Set `SUPABASE_SERVICE_ROLE_KEY` in local and Vercel server-side environment settings to enable admin member invitations and account deletion. It is server-only; never use a `NEXT_PUBLIC_` prefix or expose the value to client code.
6. Run `npm run dev` and open `http://localhost:3000`.

## First administrator
New signups are always assigned `role = 'member'` by the database trigger. Never allow the browser to choose its role. After creating and verifying your own account, promote the intended club administrator manually in the Supabase SQL Editor:

```sql
update public.profiles
set role = 'admin', membership_status = 'Active'
where email = 'your-approved-admin-email@example.com';
```

Only run that statement for an email you have verified and intend to authorize as a club administrator. Use MFA for administrator accounts and keep the Supabase service-role key out of browser code.

## Supabase Auth settings
- Configure the Supabase Site URL and redirect URLs for local development and the production domain. Allow the exact callback URL `https://your-domain.example/auth/callback` (and `http://localhost:3000/auth/callback` for local development) under Supabase Auth → URL Configuration → Redirect URLs. Both self-signup confirmation and admin invitations redirect to this callback; confirmation links fail with “requested path is invalid” if the callback URL is not allowed.
- Decide whether email confirmation is required.
- Set password and rate-limit policies appropriate to your membership.
- Restrict public signups or add an invitation/approval process if the club requires approved membership only.

## Important scope notes before launch
This is a production-oriented starter, not a security audit or hosted-service configuration. Before launch, verify your Supabase Auth redirect URLs, Vercel environment variables, backups, monitoring, rate limits and administrator MFA. Online payments are not processed by the portal; contribution rows are records only. Use a trusted payment provider and never store bank credentials or payment-card data here.

## Security model
- Postgres RLS is the source of truth; client-side route guards are for user experience only.
- Member profiles, progress records, and contribution history are readable by any authenticated account to support the member directory and shared portals. This includes contact and emergency details and must not be made available to the `anon` role.
- The `is_admin()` function is `SECURITY DEFINER` to avoid recursive profile policies.
- Signup trigger hard-codes role to `member`; self-registration cannot grant admin.
- Members cannot change their own role, email, membership status, join date, or assigned task details through direct database updates. Review any additional profile columns before extending update permissions.
- Admin account deletion verifies the signed-in administrator and removes the target Auth account through a server-only service-role client; only non-admin member accounts can be deleted from the panel.
- Public site settings and published gallery media can be read anonymously. Only administrators can edit settings, events, progress records or gallery content; members can edit only their own approved profile fields and avatar.
- Admin policies grant club-wide access only to users promoted to `admin` by a trusted operator.
