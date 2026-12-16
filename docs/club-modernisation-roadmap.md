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
