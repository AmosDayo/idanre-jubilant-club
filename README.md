# Idanre Jubilant Club Portal

A premium Next.js + TypeScript + Tailwind CSS starter backed by Supabase Auth and Postgres.

## What's included
- Responsive public landing page with optimized Unsplash imagery and configurable social links.
- Supabase email/password sign-in and membership account request.
- Role-aware routing to member dashboard or admin panel.
- Member dashboard reads only the current user's profile, contributions and tasks.
- Admin member search/filter, membership-status editing and protected account deletion.
- SQL schema with RLS policies for profiles, contributions, actions, events and persisted RSVP records.
- Supabase session refresh middleware.

## Setup
1. Install Node.js 20+ and run `npm install`.
2. Create a Supabase project.
3. In Supabase SQL Editor, run `supabase/schema.sql`.
4. Copy `.env.example` to `.env.local`, then fill in the Supabase Project URL, publishable/anon key, production site URL, and any official social profile URLs.
5. Set `SUPABASE_SERVICE_ROLE_KEY` only when enabling admin account deletion. It is server-only; never use a `NEXT_PUBLIC_` prefix or expose the value to client code.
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
- Configure the Site URL and redirect URLs for local development and the production domain.
- Decide whether email confirmation is required.
- Set password and rate-limit policies appropriate to your membership.
- Restrict public signups or add an invitation/approval process if the club requires approved membership only.

## Important scope notes before launch
This is a working starter, not a fully audited production system. The core schema and access policies are provided, but the following UI workflows need completion before being represented as available features:
- RSVP controls and calendar interaction (the `event_rsvps` table and RLS are ready).
- Admin contribution create/edit/delete and pending-action assignment screens.
- Member self-service profile update and mark-task-complete interaction.
- Membership inquiry review/approval queue.
- Audit log, backups, monitoring and security testing.
The admin dashboard currently includes membership status editing and club analytics. Do not use it to store bank credentials or sensitive payment-card data. Contributions are records only; connect a trusted payment provider if online payments are required.

## Security model
- Postgres RLS is the source of truth; client-side route guards are for user experience only.
- The `is_admin()` function is `SECURITY DEFINER` to avoid recursive profile policies.
- Signup trigger hard-codes role to `member`; self-registration cannot grant admin.
- Members cannot change their own role, email, membership status, join date, or assigned task details through direct database updates. Review any additional profile columns before extending update permissions.
- Admin account deletion verifies the signed-in administrator and removes the target Auth account through a server-only service-role client; only non-admin member accounts can be deleted from the panel.
- Admin policies grant club-wide access only to users promoted to `admin` by a trusted operator.
