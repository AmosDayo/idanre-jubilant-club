# Notification Centre 2.0

Member inbox: /dashboard/notifications. Member delivery preferences: /dashboard/notifications/preferences. Administrative optional reminder rules remain in /admin/automation.

- Uses heritage design tokens for light/dark modes, responsive cards, keyboard focus, reduced motion and forced colours.
- Counts all member-visible notifications and unread notices with exact count queries. History loads 40 records at a time; search, category/priority filters and per-category counts apply to the loaded history. Mark all as read covers all existing unread notices, not only the loaded records. Mark shown read/unread affects visible records. No deletion.
- Six UI categories and three priority labels are derived from the existing notification type, title and internal link. An action notice does not assert a live unpaid obligation or incomplete task. Follow the original link for current status.
- Read state writes are scoped to the signed-in user's own notifications; existing RLS and column grants are unchanged. Live events and 30-second refresh keep the inbox and navigation counter synchronized.
- In-app delivery remains available; email consent, separate financial/meeting WhatsApp consent and per-device push reuse existing profile/RPC/API rules. Push is scheduler-based, not real-time background delivery. Provider configuration is unchanged. Privacy preferences no longer overwrite email consent from a stale form.
- Administrative reminder rules keep existing essential confirmations and weekly limits, with explicit unsaved changes feedback.
- Run npm run check and npm test before release. Verify mobile/desktop and light/dark in an authenticated browser when available.
