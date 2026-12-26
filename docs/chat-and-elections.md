# Ask Jubilant and election rollout

## Chat

Deploy jubilant-chat from supabase/functions/jubilant-chat with JWT verification enabled. Configure GROQ_API_KEY in Supabase Edge Function secrets, never in a public Next.js variable. Use a free-tier account with an appropriate provider quota. The function uses openai/gpt-oss-20b. The per-instance throttle is a soft limit, not a global spending cap. Public mode explicitly uses the anonymous client for published information. Private requests require an active member or verified administrator. The backend checks the officer role for audit, applications and reconciliation. Public general chat shares a 12-request per minute per-instance limit with public lookups.

Club records mode uses authenticated Supabase reads, predefined intents and ledger arithmetic. It does not call Groq. Document matching covers descriptions and titles, not the linked file contents. Ledger totals exclude historical contributions. Accountability answers include historical contributions separately from imported payments. General mode sends the user's own text and up to four prior general exchanges to Groq. Never enter confidential data. No automatic forwarding from club mode. Neither mode has write tools. Conversation state is tab memory and is cleared on reload.

Test with node tests/chat.mjs. Use an active account in staging to check a two-message Groq conversation, unavailable-key fallback, signed-out rejection and an authorised ledger query. Do not log requests or keys.

## Election rehearsal

Apply supabase/elections.sql once after operations.sql using the migration system. No existing poll is converted. Run node --experimental-strip-types tests/elections.mjs with Node 22.18+ and @electric-sql/pglite installed for local tests. The test uses synthetic identities in a temporary in-memory database. Before an official election, arrange independent review and rehearse in staging.

- One contest per office. Ensure there are at least three eligible members, a verified administrator and a different verified administrator or Auditor. Auditor verification is available in Club office. Keep these accounts active through certification.
- The creating administrator generates and saves a fresh passphrase-protected election key. Back it up offline separately from the passphrase. Losing it prevents recovery. Securely arrange an independent recount with the second officer. Do not send the key in chat.
- Active, dues-paid non-admin accounts (status Active or Dues Paid) are frozen on creation. Only still-active accounts can participate. Candidates nominate themselves and can withdraw until voting starts. The club must separately confirm one account per person and candidate eligibility.
- Voting uses server time. Input times are WAT. Two candidates are required. Each participating account can submit one ballot, including abstention. Below three submissions results are withheld. This is a privacy floor, not a constitutional quorum. A tie needs a separately authorised runoff.
- After closing the creator counts, then another verified administrator or Auditor counts the same encrypted set. Identical category totals publish automatically. Mismatches block publication. Escalate any mismatch, invalid envelope or lost key to election officials. No officer should edit the live database to change an outcome.

## Assurance limits

Browsers encrypt candidate codes with RSA-OAEP before submission. Only encrypted envelopes are stored in the ballot table. A separate roll marks participation. Key files use PBKDF2 and AES-GCM. This is not a certified, coercion-resistant or independently verifiable election system. Key custodians can inspect individual decrypted choices. A compromised client or correlation of privileged infrastructure logs and keys could defeat secrecy. Two colluding tally officers could submit false matching totals. Small groups can allow inference. An independent security and governance review is necessary before relying on this for binding elections.

Deploy jubilant-public with its shared engine and public gateway access. Its entry point forces anonymous reads for every caller, including signed-in callers. Keep JWT verification enabled on jubilant-chat for private records. Never pass a service key to either client.

### Responsive Ask Jubilant workspace
The standalone and floating assistant use the same conversation component. The standalone route hides portal search, keeps the message composer visible using the visual viewport, and uses a desktop conversation sidebar or mobile drawer. History uses the existing owner-only RLS policy. Saved Club records contain questions and routing context only; saved General conversations include responses. Saving is manual by default with opt-in automatic saving for the current session. Browser-dependent dictation, local read-aloud for private answers, sharing and non-confidential TXT/MD/CSV excerpts are supported. Binary private documents remain in the authorised Knowledge Centre workflow. No external search provider or broader data permission is introduced.

### Meeting Studio and direct club answers
The private officer workspace includes pause/resume, live audio meter, wake-lock where supported, draft autosave, transcript formatting and search, audio playback, translation to supported languages, structured minutes, and optional automatic processing and publication. Publication requires per-session explicit officer authorisation and participant consent; a database trigger publishes only a successful minutes job for an open meeting, revalidates the officer, closes the meeting and logs the action. It cannot overwrite published minutes. Raw audio/transcripts remain private. Proposed actions are not assigned. Translation is separate, up to 6,000 characters per request; SRT end timing is estimated. The existing 25 MB file limit and 60,000-character minutes limit remain. Ask Jubilant answers from caller-authorised records and offers source links as references. Static helper prompts are hidden; privacy information is available on demand, with first-use external AI consent.
