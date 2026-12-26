# Idanre Jubilant Club Portal

A premium Next.js + TypeScript + Tailwind CSS starter backed by Supabase Auth and Postgres.

## What's included
- Responsive public landing page with optimized photography, editable content, events, leadership and a community image/video gallery.
- Supabase email/password sign-in and membership account request.
- Role-aware routing to member dashboard or admin panel.
- Member dashboard reads only the current user's private profile, contributions and tasks.
- Admin member search/filter, invitation emails, individual member progress pages, role/status management and protected account deletion.
- Admin TOTP verification enforced in admin routes, privileged APIs, and database policies, plus an append-only audit history of administrator changes.
- Pending membership application review with approval/decline emails and member-only access restrictions for declined applicants.
- Member-controlled directory with opt-in profile details and non-financial activity milestones; contact, emergency, demographic and financial details remain private to the member and administrators.
- Member profiles with avatar upload, editable personal/emergency details and a dues/activity ledger.
- Event calendar with RSVP change alerts for administrators, downloadable calendar files, cancellation notices, attendance check-in, optional Resend email notices and scheduled reminders.
- Member announcements and a resources library managed by administrators.
- Profile privacy and email notification preferences.
- Admin website editor, social link manager, event publisher and gallery media uploader.
- SQL schema with RLS policies for private profiles, contributions, progress, content, notifications, events and RSVP records.
- Supabase session refresh middleware.

## Setup
1. Install Node.js 20+ and run `npm install`.
2. Create a Supabase project.
3. In Supabase SQL Editor, run `supabase/schema.sql`. Re-run this script when updating an existing project; additions are designed to be idempotent.
4. Copy `.env.example` to `.env.local`, then fill in the Supabase Project URL and publishable/anon key. Set the production site URL for metadata; social profile links are configured in Admin → Homepage and social links.
5. Set `SUPABASE_SERVICE_ROLE_KEY` in local and Vercel server-side environment settings to enable admin member invitations, account deletion and scheduled event reminders. It is server-only; never use a `NEXT_PUBLIC_` prefix or expose the value to client code.
6. For email delivery, add `RESEND_API_KEY` and a verified-domain `RESEND_FROM_EMAIL` to Vercel. Set `CRON_SECRET` there for daily event reminders. Without Resend configuration, in-app notifications still work, but application decision and event emails are not sent.
7. Run `npm run dev` and open `http://localhost:3000`.

## First administrator
New signups are always assigned `role = 'member'` by the database trigger. Never allow the browser to choose its role. After creating and verifying your own account, promote the intended club administrator manually in the Supabase SQL Editor:

```sql
update public.profiles
set role = 'admin', membership_status = 'Active'
where email = 'your-approved-admin-email@example.com';
```

Only run that statement for an email you have verified and intend to authorize as a club administrator. The administrator's next sign-in will require setup or verification of a TOTP authenticator app before the admin panel becomes available. Keep the Supabase service-role key out of browser code.

## Supabase Auth settings
- Configure the Supabase Site URL and redirect URLs for local development and the production domain. Allow the exact callback URL `https://your-domain.example/auth/callback` (and `http://localhost:3000/auth/callback` for local development) under Supabase Auth → URL Configuration → Redirect URLs. Signup confirmation, password recovery, and admin invitations use this callback; email links fail with “requested path is invalid” if it is not allowed.
- Decide whether email confirmation is required.
- Set password and rate-limit policies appropriate to your membership.
- Keep Supabase Auth TOTP MFA enabled. Admin access checks the session's `aal2` assurance level; newly promoted administrators enroll an authenticator at their next sign-in.
- Public signups start as Pending. Review them in Admin → Applications; approval unlocks member resources, announcements, directory access and RSVPs, while decline retains the account as Rejected and redirects it to an application-status page.

## Important scope notes before launch
This is a production-oriented starter, not a security audit or hosted-service configuration. Before launch, verify your Supabase Auth redirect URLs, Vercel environment variables, backups, monitoring, rate limits and administrator MFA recovery process. Online payments are not processed by the portal; contribution rows are records only. Use a trusted payment provider and never store bank credentials or payment-card data here.

## Security model
- Postgres RLS is the source of truth; client-side route guards are for user experience only.
- Private profile fields, progress records and contribution history are readable only by the profile owner and administrators. `member_directory` and `member_shared_progress` expose only opted-in fields and selected non-financial activity, and only to signed-in users.
- The `is_admin()` function is `SECURITY DEFINER` to avoid recursive profile policies.
- `is_admin()` requires both an admin profile role and Supabase Auth assurance level `aal2`. The audit log records actor, action, record, and changed field names only; sensitive before-and-after values are omitted.
- Signup trigger hard-codes role to `member`; self-registration cannot grant admin.
- Members cannot change their own role, email, membership status, join date, or assigned task details through direct database updates. Review any additional profile columns before extending update permissions.
- Admin account deletion verifies the signed-in administrator and removes the target Auth account through a server-only service-role client; only non-admin member accounts can be deleted from the panel.
- Public site settings, published gallery media and event listings can be read anonymously. Announcements and resources require sign-in. Only administrators can manage these records; members can edit only their own approved profile and privacy preferences and RSVP for themselves.
- Member avatar storage is private. Signed avatar URLs are issued only to the owner, administrators, and members allowed to view that profile photo.
- Admin policies grant club-wide access only to users promoted to `admin` by a trusted operator.

## Club finances
Apply supabase/finance.sql once after schema.sql on new projects. Skip it if the club_finance_ledger migration is already present. No sample data is loaded.
From Admin overview open Club finances → Manage. Assign an active non-admin member. The secretary opens Club finances → Manage, verifies an authenticator and posts entries. To change officers, replace the assignment. Verify the member number first.
All active members see the posted names, notes, amounts and audit history. Never enter account numbers, credentials or personal contact details. Review club disclosure rules before import. Legacy contributions are separate. Use one cutover date and avoid double-counting opening cash, investments and historical payments.
Charge dues or levies by billing month before recording payments. Payment counts as cash income. Investment principal transfers change cash but are excluded from income and expenses. Projections use simple actual/365 interest. Record interest and returned principal separately. Reconcile compares the statement to end-of-day ledger cash. Reverse errors before closing a period. Close is irreversible. Export filtered reports as CSV or print to PDF.
For isolated database tests install @electric-sql/pglite temporarily and run node tests/finance.mjs from the project root. Before rollout test with two signed-in browsers, verify updates and check the Supabase backup and recovery plan.

### Unified officer appointments
Apply `supabase/secure_officer_permissions.sql` after the existing office and finance scripts before using the unified appointment interface. Run `npm test` on an isolated database (the tests use PGlite). Do not run appointment tests against production.

### Installing the club web app
Visit the public website and select **Install app**, or open `/install`. Chrome and compatible browsers can show a native installation prompt; iPhone/iPad users can use Safari Share → Add to Home Screen. The app shares the website account and current server data. The installable app retains its manifest identity and uses the automatically generated versioned IJC icons; browsers control launcher icon refresh timing. Only the fixed public offline help guide is cached by the service worker, never private pages or API records.
