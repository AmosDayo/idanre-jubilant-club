# Production assurance register

## Security remediation
The four public projections now use security-invoker views backed by explicitly gated, private-schema lookup functions. This preserves the existing shared-member fields, row eligibility, and view contract without granting access to profiles or other source tables. The intentional public club identity remains public. Trigger-only entry points and guarded administrative RPCs no longer grant unnecessary anonymous execution. The private archive trigger uses a fixed search path. Meeting action policy semantics are unchanged; its user lookup uses an initplan. New foreign-key indexes support the operational register. The isolated SQL regression compares projection values and denies anonymous/pending access.

Remaining intentionally callable RPCs must be reviewed by their actual authorization contracts, not bulk revoked to make an advisor report green. Password breach protection requires supported Auth configuration. Do not broaden source-table policies, switch off MFA or publish private records.

## Browser and accessibility
The public browser workflow uses Chromium at 320, 390 and 1280 CSS pixels; checks public pages, anonymous redirects, horizontal overflow and axe WCAG tags. It runs against the official production origin only and uses no credentials, previews, real payments or member submissions. A failing audit is evidence requiring remediation, not a waiver. It is not authenticated browser coverage, physical device testing or complete WCAG 2.2 AA conformance.

## Release acceptance gates
- Production deployment Ready with main SHA, domain, no preview, green CI.
- Database migration verified using ACL checks and role-specific read-only comparisons; no records inserted.
- Authorised test accounts and browser: active, pending, suspended, officer, verified administrator. Exercise notification preferences, directory, receipt, risk register, term handover and welfare privacy with designated fictional data; never use an actual payment as a test.
- Controlled recipient email addresses and opted-in WhatsApp/push devices: verify actual delivery of registration, recovery and generic notices. Provider acceptance is not inbox delivery. No bulk member notifications for testing.
- Restore a current backup to a separate isolated environment with approved cost/retention and protected credentials. Verify database counts and checksums, storage objects, Auth, MFA and recovery procedures. Never restore over the production project. Isolated SQL fixtures do not substitute for a real backup restore.
- Manual keyboard/screen reader, dark/high contrast, text resize and touch testing on physical devices.
- Club approval of officer tenure/succession rules; recorded term metadata never automatically changes appointment.
