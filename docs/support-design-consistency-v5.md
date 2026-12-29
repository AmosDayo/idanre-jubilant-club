# Premium design consistency and support centre v5
- Shared semantic design tokens applied to additional existing portal cards, banners and standard controls. Specialised financial/reporting layouts, public photo overlays, print and mobile dock remain independent.
- Help centre: local bilingual search and category filtering, role-sensitive articles, existing onboarding, direct support links, explicit chevron ownership, offline public guide.
- Accessibility page uses the same shell and banner; existing account sync and preferences remain unchanged.
- Profile tenure: WAT as-of calendar date; completed calendar months from original date, clamped to the end of short months; residual days; missing or future dates display Not recorded.
- All links route through existing page guards; no new authorisation or database modifications. Public-only offline cache updated, private records not cached.
- Browser tests use the actual HelpCentre component in an isolated compiled-CSS fixture, not authenticated production sessions. Existing workflows verify layout and security contracts; a full visual audit of all routes still requires authenticated browsers and devices.
