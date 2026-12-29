# Club Finance Suite 3.0
Reports, transactions/audit and investments share the existing premium tokens, mobile width, 44px controls and compact responsive cards. Reports default to cash statements and isolate reconciliation (existing authorised server panel), budget, forecast and assurance. Cash and budget share the period selector; reconciliation uses its own statement month, forecast and assurance use today's verified ledger. The budget uses the existing recorded annual budget convention, not a new approval system.

Transactions and audit retain the full source data and CSV export while presenting essential fields in compact expandable rows. The ordinary list uses corrected live entries; audit includes reversal and reversed records and distinguishes nominal entry amounts from cash effect. All filtered records export; 20 rows per screen page. Print includes all matching rows, not hidden posting forms.

Investments distinguish an as-of position from commencement year; maturity dates and outstanding principal derive from corrected ledger entries as of that date. Summary covers all holdings at that date; view and search affect list/export. Original maturity projections are not guarantees. Existing verified posting controls are collapsed until opened, and hash links open them. No database or permission changes.

Validation: calculation regressions and existing security tests. Authenticated production visual acceptance on desktop and physical mobile remains required.

The forecast and assurance panels include their own CSV and print controls; the portfolio uses a single integrated position banner. Browser geometry checks use rendered React fixtures with fictional records, not live member data.
