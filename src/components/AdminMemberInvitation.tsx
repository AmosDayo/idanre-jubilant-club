"use client";

import { useState, type FormEvent } from "react";
import { normalizeEmail, emailValidationMessage } from "@/lib/email-validation.mjs";

export default function AdminMemberInvitation() {
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [invitePhone, setInvitePhone] = useState("");
  const [inviteAccountType, setInviteAccountType] = useState<"official" | "test">("official");
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState("");
  const [inviteSuccess, setInviteSuccess] = useState("");

  async function inviteMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inviting) return;
    const address = normalizeEmail(inviteEmail);
    if (!address) { setInviteError(emailValidationMessage); setInviteSuccess(""); return; }
    setInviteEmail(address);
    setInviting(true);
    setInviteError("");
    setInviteSuccess("");
    try {
      const response = await fetch("/api/admin/members/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: inviteName, email: address, phone: invitePhone, accountType: inviteAccountType })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "The invitation could not be sent.");
      const deliveredAddress = result.member?.email || address;
      setInviteSuccess(`Invitation sent to ${deliveredAddress} for a ${result.accountType === "test" ? "Test" : "Official"} account. They can use the email link to set up their account.${result.auditWarning ? ` ${result.auditWarning}` : ""}`);
      setInviteName("");
      setInviteEmail("");
      setInvitePhone("");
      setInviteAccountType("official");
    } catch (failure) {
      console.error("Unable to invite member.", failure);
      setInviteError(failure instanceof Error ? failure.message : "The invitation could not be sent.");
    } finally {
      setInviting(false);
    }
  }


  return (
    <section className="premium-panel pd-register" aria-labelledby="member-invitation-heading">
      <header>
        <h2 id="member-invitation-heading" className="serif text-2xl">Invite a member</h2>
        <p className="mt-1 text-sm">Send a secure invitation so a member can activate their account and complete their profile.</p>
      </header>
      <form onSubmit={inviteMember} className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium">Full name<input className="field mt-2" autoComplete="name" required minLength={2} maxLength={160} value={inviteName} onChange={(event) => setInviteName(event.target.value)}/></label>
        <label className="text-sm font-medium">Email address<input className="field mt-2" type="text" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="email" required value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} onBlur={(event) => setInviteEmail(event.currentTarget.value.trim())}/></label>
        <label className="text-sm font-medium">Phone number<input className="field mt-2" type="tel" autoComplete="tel" maxLength={40} value={invitePhone} onChange={(event) => setInvitePhone(event.target.value)}/></label>
        <label className="text-sm font-medium">Account type
          <select className="field mt-2" value={inviteAccountType} onChange={event => setInviteAccountType(event.target.value === "test" ? "test" : "official")}>
            <option value="official">Official</option>
            <option value="test">Test</option>
          </select>
        </label>
        {inviteError && <p className="sm:col-span-2 rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{inviteError}</p>}
        {inviteSuccess && <p className="sm:col-span-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800" role="status">{inviteSuccess}</p>}
        <div className="sm:col-span-2"><button disabled={inviting} className="btn btn-primary disabled:opacity-60">{inviting ? "Sending invitation…" : "Create member & send invitation"}</button></div>
      </form>
    </section>
  );
}
