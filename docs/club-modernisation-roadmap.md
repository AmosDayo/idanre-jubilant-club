# Club platform modernisation
## Release scope
- Shared administrative layout, reorganised navigation, initial standalone assistant improvements.
- Executive performance section using existing authorised ledger and office records; attendance uses recorded eligible event opportunities for current included members.
- Member service shortcuts; existing digital membership card retained.
- Manifest and installation prompt foundation, no private offline cache or push notifications.
## Remaining implementation and acceptance gates
- Complete page-specific workflows: event calendar, attendance check-in tokens (prevent replay), content preview/versioning, document previews restricted to authorised sources, assistant persistent history/recovery with consent, mobile conversation sidebar.
- Governance: constitution register/version approval, term dates and succession/handover, verified archival leadership. Confirm constitution and approved reporting relationships before configuring rules.
- Finance: test existing maker-checker and reconciliations, budget variance, period closure and reversals, concurrency and duplicate submission controls.
- Project: milestones, risks, issues and closeout records with role-specific access.
- Welfare: confidentiality and retention verification; no private welfare details in broad dashboards.
- Membership: certificate approval and validation, recognition and member engagement.
- Automation: inspect existing jobs, notification preferences, deduplication, failure and recovery. Configure future term/review/report reminders only after authoritative dates and schedules are supplied. No test emails without authorisation.
- Reliability: test restores from isolated backups, permission matrix including anonymous/active/suspended/officer/verified admin, audit immutability and retention, device sessions, monitoring and production error scans. No claim of completed restore/security audit without evidence.
- PWA: verify installation on target browsers, add appropriate icon assets, evaluate push permission and notification preferences; no offline private records.
## Deployment acceptance
Typecheck, existing and new regression tests, successful preview, authenticated visual and workflow checks on mobile and desktop, then production verification. No bypass of existing database policies or financial approvals.

## December 26 follow-up
- Current member meeting-action counts and deadline filters; executive action counters and a current-record briefing export.
- Three-full-month operating cash scenarios with explicit assumptions and insufficient-history guard; no changes to the ledger or payment approvals.
- Closed meeting outcome filter and project target-date watch in existing authorised office views.
- Remaining: scheduled briefing distribution, AI proactive delivery, payment-provider setup and verified webhooks, push infrastructure, binding quorum rules and attendance mapping, source-linked cross-record AI retrieval and physical-device/restore testing. Do not represent read-only scenarios or registers as completion of these items.
- This release branch is excluded from Vercel preview deployment; run GitHub regression checks before production merge.

## Governance and operational notices
- Quorum readiness worksheet uses officer-confirmed counts and threshold only; it does not certify attendance or bind votes. Existing advisory polls open separately, without disrupting recording.
- Officer-confirmed speaker labels update one timestamped speech line without changing words or storing audio; automated cross-section diarisation is not claimed.
- Service-only daily routine adds meeting deadline reminders and weekly executive-dashboard prompts, honours existing preferences, excludes suspended/banned/test accounts, and deduplicates by week. Apply supabase/operational_notices.sql before deploying the updated scheduler.
- Payment gateway and background push still require verified provider/configuration, plus end-to-end device and payment tests. No payment posting or notification permissions were weakened.

## Delivery integrations (disabled by default)
- Apply supabase/delivery_integrations.sql before deploying. RLS-enabled service-only gateway receipt and device subscription records; no new direct member grants.
- Paystack hosted checkout pays one existing outstanding obligation, verifies reference, exact amount, currency, environment and provider success server-side, and routes the confirmed payment into existing independent approval. Webhook validates the modern timestamped signing secret before re-verification and saves confirmation; member explicitly submits the allocation. No automatic ledger posting. An ambiguous reference remains blocked for review rather than risking a second charge. Club finance officers must reconcile unresolved references and changed balances against the merchant dashboard. No provider credentials or real payments in automated tests.
- Configure an approved club merchant account, PAYSTACK_SECRET_KEY and PAYSTACK_WEBHOOK_SIGNING_SECRET in production secrets, register /api/payments/paystack-webhook, verify callback origin and run isolated test-mode success/failure/replay/reconciliation tests before enabling CLUB_ONLINE_PAYMENTS_ENABLED. Production requires a live key. Never collect live money until the settlement account and approvals are confirmed.
- Browser push uses explicit per-device opt-in, VAPID keys, allowlisted push-service endpoints and generic encrypted notices only. Configure CLUB_VAPID_PUBLIC_KEY, CLUB_VAPID_PRIVATE_KEY and CLUB_VAPID_SUBJECT; test consent, sign-out, revocation and device delivery before enabling CLUB_PUSH_ENABLED. Daily scheduler claims up to 50 eligible devices with new unread notices; no repeat claims on the same day. Provider acceptance is not proof of delivery. No private content is cached or displayed on a lock screen.
- Optional English-only Deepgram speaker separation labels sections independently and retains original text-only fallback for English, Yoruba and Nigerian Pidgin. Officer confirmation is still required; no cross-section biometric identity matching. Ask Jubilant now displays current authorised personal briefing links.
- Physical-device tests, live gateway settlement, background push delivery and formal constitutional attendance/quorum binding remain acceptance gates.

## Premium meeting centre
- Additive private scheduling and RSVP records; original meeting cases remain the official shared agenda/minutes register. New schedules, links, WAT time, format, category, duration, venue, chair, member notifications and daily reminders. Dedicated per-meeting route, responsive centre, lifecycle controls, minutes library and calendar export. Join URLs are never inserted into shared case text, notifications or calendar files; restricted links are returned only to verified meeting officers. This is link access, not confidentiality of the whole meeting record.
- Existing Meeting Studio retains its text-only capture, consent and publication workflow. RSVP is not attendance evidence. Separate selected-participant privacy, QR check-in, agenda-item timers, and true conferencing audio integration remain separate security-sensitive work; no constitutional thresholds inferred. Physical-device visual QA and authenticated real-meeting acceptance remain required.
- Apply supabase/meeting_centre.sql before deploying updated scheduler.

## Meeting workbench follow-up
- Selected participant invitations, server-side participant eligibility and join-link/RSVP restrictions, test-account separation. Existing shared agenda/minutes visibility intentionally remains unchanged; do not use for confidential meeting content.
- Verified attendance with member-card QR (native camera scanning where supported, paste/selection fallback), officer-confirmed physical/virtual attendance, corrections and audit history. QR is identification only; no automatic presence claim. Quorum is an officer-confirmed readiness worksheet, not a binding authorization.
- Officer-managed timed agenda with presenter, progress, one active item, completion/deferral; meeting countdown and published minutes print/PDF. Existing studio audio storage and consent rules remain unchanged. Physical-device tests, full private agenda visibility, formal approval/archiving workflow and provider-native conferencing capture remain separate acceptance items.
- Apply supabase/meeting_workbench.sql after meeting_centre.sql before release. Both are additive except expanding the existing link_access constraint.

## Meeting assurance and briefing
- Confidentiality is opt-in on new restricted meetings; title/agenda/official minutes and schedule details filtered in club_overview, portal_topics and schedule listing, including the existing Ask Jubilant read path. Verified meeting officers retain governance access; selected participants can read authorised published records. No retroactive secrecy for previously shared meetings. Confidential action assignments restricted to eligible participants. Generic invitations remain content-free.
- Scheduled meetings now require immutable review versions and a distinct verified reviewer before publishing. Database trigger also blocks old direct publication paths, while existing worker output is retained for manual review. Historical unscheduled meetings keep legacy workflow. Archive/restore is a marker, not deletion. Published content remains immutable. Apply supabase/meeting_assurance.sql before deploying.
- AI pre-meeting briefing is on-demand, verified officer only, consent-gated, ephemeral and source-linked. Uses current agenda, prior shared published excerpts and relevant personal pending actions; no join URLs, no private historical excerpts, no automatic publication. Provider failures return clearly labelled source-only fallback.
- Direct browser-tab audio and optional microphone mixing use the existing short PCM text-only transport; video is never processed or stored. Browser support and participant consent required. Native Teams/Zoom/Meet bots or SDK integrations are not included. Physical device/browser and authenticated role acceptance tests remain necessary.

## Notification delivery upgrade
- Retain canonical notify_finance_event; remove redundant alert_payment and club_ledger_notice triggers only. Historical inbox and ledger untouched. Existing payment decision notices remain separate from ledger posting notices.
- New meeting invitations/reminders and recognised finance notices enqueue opt-in email to the confirmed Auth email. No historical backfill; generic external message and secure portal link only. Meeting WhatsApp has distinct consent, existing club enable gate, approved WHATSAPP_MEETING_TEMPLATE (no parameters), and provider settings. Existing finance WhatsApp delivery remains separate. Apply supabase/notification_delivery.sql before release.
- Private service-only outbox claims once, checks active eligibility/consent/meeting access again at send time, cancels stale pending rows after 48 hours, marks ambiguous outcomes failed rather than blindly retrying. Resend idempotency key is per notice. Provider acceptance is not proof of inbox delivery. Daily scheduler is not instant; long backlogs require monitoring. WhatsApp credentials/template approval remain external activation requirements.
- Notification centre category filters, contextual actions, WAT timestamps and live refresh. Device push requires compatible browser, opt-in and VAPID configuration; no private data on lock screens.
