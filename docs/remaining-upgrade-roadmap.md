# Club modernisation — member experience and operational refinement
This release delivers a shared event agenda/calendar with WAT dates, past/upcoming views and RSVP safeguards; authorised non-confidential meeting summaries only (no join links); a paginated title-searchable newsroom; document counts and latest-listed version labels with HTTPS/relative link validation; digital membership card presentation; accountability filter/reset improvements; an authorised reporting index; searchable application review; and recorded automation exception metrics. Existing RLS, financial posting, approval/MFA, member identity and delivery policies remain unchanged. No database migrations or provider configuration changes.

## Boundaries
- Calendar loads up to 100 upcoming and 100 past visible public events; meeting summaries come from the existing authorised schedule RPC. Confidential meetings remain in their existing secure workspace. Past RSVPs are read-only in the UI. RSVP is not verified attendance.
- Announcements have title search and 12-per-page history. Featured means newest visible publication, not an administrator pin. Category/pin metadata needs a separate schema and workflow decision.
- Document links must be HTTPS or same-origin relative. No new storage permissions, public URLs, or embedded private-document previews. Existing library access remains authoritative. Digital card QR opens the profile; it is not a cryptographic membership certificate.
- Reporting centre links to existing reports and exports; it does not invent balances or implement a second financial engine. New accounting period closure, forecasts, receipt verification, project risk/term records, confidential welfare changes and formal governance workflows require separate requirements and regression review.
- Existing Ask Jubilant history and role-scoped sources retained. Exception watch counts recorded failures over rolling seven days and stale unfinished runs; no automatic retry, new external alert or email delivery claim.

## Production assurance checklist (not yet signed off)
1. Verify main commit, Vercel Ready, alias, CI, and no preview. Check available runtime errors.
2. Use authorised test accounts with non-sensitive data to exercise sign-in, MFA, pending/suspended gates, member/office/admin visibility, and receipt/payment review without posting real financial transactions.
3. Test real Android/iOS/desktop, responsive keyboard and screen-reader navigation, dark/high-contrast/simple/large text, PWA install, push consent and offline handling. Check WCAG 2.2 AA with assistive technology; source tests are not certification.
4. Verify Gmail SMTP sign-up, recovery, and confirmation using controlled recipient accounts; operational email and WhatsApp/push providers are separate. Provider acceptance is not inbox delivery.
5. Verify backup restore in an isolated environment; never restore over production as a test. Confirm plan retention and recovery objectives before changing infrastructure.
6. Measure real web vitals and query timings; do not claim field performance from source tests. Establish alert recipients and consent before enabling external alerts.
