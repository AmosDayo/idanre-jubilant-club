# Club operations release

Apply supabase/operations.sql once, after schema.sql and finance.sql, then apply supabase/office_roles.sql and supabase/admin_officer_role_assignments.sql. Run each as a migration before switching traffic. The role migrations add the private officer catalog, administrator-gated role-management RPCs, and support assigning any active directory member, including administrators, to an officer role. Newly added roles default to member-level permissions. This change makes legacy contribution entry read-only and moves expense posting to the approval workflow. Do not re-run the original finance.sql on an upgraded project.

## Before release

1. Confirm a current backup and restore it to an isolated project. Verify record counts, file recovery, login redirects and MFA recovery. Check access as a member, suspended account, verified admin, secretary and reviewers. Keep production service credentials out of preview builds. Use separate Supabase projects for previews.
2. Run npm test. Fixtures are fictional and the PGlite tests never open a network connection. Run npm run check and npm run build.
3. Confirm approval rules with the club. A verified administrator assigns the Financial Secretary under Club finances and active directory members, including administrator accounts, to officer roles under Club office. Until then expenses cannot post. Review assignments after suspensions and officer changes. Officers need authenticators.
4. Confirm the cron secret and server credentials in the production deployment. Verify the daily reminder job logs before enabling monthly dues. The schedule starts next month for eligible active members and skips any previously billed month including reversals. It does not backfill missed months. A change of secretary disables scheduling.
5. Verify the website name, crest, email, membership rules, history and event times. Publish approved content in Club office and the existing website editor. Confirm financial visibility and record retention with members before publishing.
6. Review archive entries individually. Check duplicates, dates and opening cash first. The import records the payment in its original month and creates an equal charge for dues or levies. For a partial payment, an existing bill, an advance, a closed period or amounts already reflected in opening cash, reconcile manually instead. Receipt links are personal. Historical archive visibility follows existing preferences.
7. Submit expenses in Club office. Treasurer verifies, President approves, then the originating secretary posts. Use reversals only for corrections. Do not put private documents or sensitive data into descriptions. Budget entries are additive. Polls are advisory with one vote per account. Database administrators can associate votes with accounts. Do not use for secret elections.
8. Test live updates with separate sessions in staging. Test closed periods, repeated CSV uploads, individual payment receipts, member privacy, welfare access, officer reassignment and notification delivery. Identical imports are blocked, but files containing overlapping or modified rows still need review. Payment collection remains offline.

## Recovery

Pause writes during recovery. Redeploying the old UI alone will not restore the old posting workflow. Preserve the new journal, decisions and approvals before any rollback. Restore to a separate project first, reconcile new payments and audit history, and validate before switching traffic.
