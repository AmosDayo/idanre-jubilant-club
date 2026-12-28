# Member Dashboard 2.0

The member home (/dashboard) is a concise overview, not a full reporting workspace.

- Welcome banner, profile and digital member-card shortcuts, four essential metrics, personalised next actions, six quick services, next eligible meeting (or next public event) and one latest announcement.
- Admin routing and active-member gates remain intact. Pending/restricted members receive a status-focused home without active-only queries.
- Outstanding balance uses only the personal ledger, matching My Statement's per-period positive outstanding amounts in kobo. Failed data is shown as unavailable, never zero. Meeting and personal task counts are independently checked before combining. Event attendance is the count of recorded event check-ins, with member profile activity accessible separately.
- The unread KPI uses a distinct real-time subscription and existing 30-second refresh and read-state synchronization.
- The /dashboard/actions page retains the existing meeting action tracker and role duties, and lists up to 100 pending personal tasks (read-only). Legacy /dashboard#meeting-actions links still lead to the next-action panel.
- Finance reports, payment receipts, investments, full profile and member activity remain in their dedicated routes. Profile reminders, elections, RSVP and welfare follow-up remain contextual. The bilingual welcome guide remains available and collapsible.
- Uses existing shared design tokens, mobile and large-text layouts, simple-mode preference, reduced motion and high contrast. No database migration or permission change.
- Tests validate helpers and source contracts; verify authenticated mobile/desktop and dark mode visually when possible.
