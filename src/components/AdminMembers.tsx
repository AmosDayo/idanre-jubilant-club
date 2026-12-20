"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { displayClubPosition } from "@/lib/club-position";
import { ChevronDown, Search, UserPlus } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { TestAccountControls } from "@/components/MemberTestAccounts";

type Member = {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  role: string;
  club_position?: string | null;
  membership_status: string | null;
  join_date: string | null;
};

export default function AdminMembers({
  initialMembers,
  initialTestAccountIds,
  currentUserId,
  configuredPositions = [],
}: {
  initialMembers: Member[];
  initialTestAccountIds: string[] | null;
  currentUserId: string;
  configuredPositions?: string[];
}) {
  const [members, setMembers] = useState(initialMembers);
  const [testAccountIds, setTestAccountIds] = useState(initialTestAccountIds);
  useEffect(() => setTestAccountIds(initialTestAccountIds), [initialTestAccountIds]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [position, setPosition] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const positions = Array.from(new Set([...configuredPositions.map(displayClubPosition), ...members.map(m => displayClubPosition(m.club_position))])).sort();
  useEffect(() => setMembers(initialMembers), [initialMembers]);
  const [selected, setSelected] = useState<Member | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteOptions, setShowDeleteOptions] = useState(false);
  const [memberTestPreview, setMemberTestPreview] = useState<{memberId:string;marked:boolean;blocked:boolean;blocking_reasons?:string[];ledger_entries:number;cash_removed:number;dues_removed:number;refunds:number;submissions:number;contributions:number;attendance:number;rsvps:number;progress:number;notifications:number}|null>(null);
  const [testBusy,setTestBusy]=useState(false);
  const testPreview = memberTestPreview && memberTestPreview.memberId === selected?.id ? memberTestPreview : null;
  const selectedAccountType = testPreview
    ? testPreview.marked ? "test" : "official"
    : !selected || testAccountIds === null
      ? ""
      : testAccountIds.includes(selected.id) ? "test" : "official";

  async function testAction(operation: "mark" | "unmark" | "preview"){
    if(!selected||testBusy)return;
    const id=selected.id;
    let confirmation:string|null=null;
    if (operation === "mark") {
      if (members.find(member => member.id === id)?.role !== "member") return;
      confirmation = window.prompt("Confirm that every payment and personal record belonging to this account is dummy data. Test records are excluded from official reporting and the account is subject to test expiry. Type CONFIRM TEST ACCOUNT.");
      if (confirmation !== "CONFIRM TEST ACCOUNT") return;
    }
    if (operation === "unmark" && !window.confirm("Change this account to Official? Its activity may be included in official reports, and automatic test expiry will stop.")) return;
    setTestBusy(true);setNotice("");
    try{
      const db=createClient();
      const {data,error}=await db.rpc("club_test_account",{target_id:id,operation,confirmation});
      if(error)throw new Error(error.message);
      if (typeof data?.marked !== "boolean") throw new Error("Unable to verify the account type.");
      setMemberTestPreview({ ...data, memberId: id });
      setTestAccountIds(current => {
        if (current === null) return null;
        const remaining = current.filter(memberId => memberId !== id);
        return data.marked ? [...remaining, id] : remaining;
      });
      setNotice(operation === "mark" ? "Account type changed to Test." : operation === "unmark" ? "Account type changed to Official." : "Cleanup impact preview loaded.");
      if (operation !== "preview") window.dispatchEvent(new Event("club-members-changed"));
    }catch(e){setNotice(e instanceof Error?e.message:"Test account operation failed.");}
    finally{setTestBusy(false);}
  }
  const [notice, setNotice] = useState("");
  const [pageNotice, setPageNotice] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [invitePhone, setInvitePhone] = useState("");
  const [inviteAccountType, setInviteAccountType] = useState<"official" | "test">("official");
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState("");
  const [inviteSuccess, setInviteSuccess] = useState("");
  const manageTriggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inviteFormRef = useRef<HTMLFormElement>(null);
  const wasDialogOpen = useRef(false);
  const selectedMemberId = selected?.id;

  const filtered = useMemo(
    () => members.filter((member) => (`${member.full_name || ""} ${member.email || ""} ${member.phone || ""} ${displayClubPosition(member.club_position)}`).toLowerCase().includes(search.toLowerCase()) && (status === "All" || member.membership_status === status) && (!position || displayClubPosition(member.club_position) === position) && (!typeFilter || testAccountIds === null || testAccountIds.includes(member.id) === (typeFilter === "test"))),
    [members, search, status, position, typeFilter, testAccountIds]
  );

  useEffect(() => {
    if (inviteOpen) inviteFormRef.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, [inviteOpen]);

  useEffect(() => {
    if (!selectedMemberId) {
      if (wasDialogOpen.current) {
        if (manageTriggerRef.current?.isConnected) manageTriggerRef.current.focus();
        else searchInputRef.current?.focus();
      }
      wasDialogOpen.current = false;
      return;
    }
    wasDialogOpen.current = true;
    const firstControl = dialogRef.current?.querySelector<HTMLElement>("select, button");
    firstControl?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setSelected(null);
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href]'
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!dialogRef.current?.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [selectedMemberId]);

  async function inviteMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setInviting(true);
    setInviteError("");
    setInviteSuccess("");
    try {
      const response = await fetch("/api/admin/members/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: inviteName, email: inviteEmail, phone: invitePhone, accountType: inviteAccountType })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "The invitation could not be sent.");
      const member = result.member as Member;
      setMembers((current) => [member, ...current.filter((entry) => entry.id !== member.id)]);
      if (result.accountType === "test") setTestAccountIds(current => current === null ? null : [...new Set([...current, member.id])]);
      setInviteSuccess(`Invitation sent to ${member.email} for a ${result.accountType === "test" ? "Test" : "Official"} account. They can use the email link to set up their account.${result.auditWarning ? ` ${result.auditWarning}` : ""}`);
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

  async function saveStatus() {
    if (!selected) return;
    setSaving(true);
    setNotice("");
    try {
      const supabase = createClient();
      const { error } = await supabase.from("profiles").update({ membership_status: selected.membership_status, role: selected.role }).eq("id", selected.id);
      if (error) throw error;
      setMembers((current) => current.map((member) => member.id === selected.id ? selected : member));
      setNotice("Member details updated.");
    } catch (failure) {
      console.error("Unable to update member details.", failure);
      setNotice("Could not save the member. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteMember(operation: "remove" | "erase-test") {
    if (!selected || deleting || testBusy || saving) return;
    const id = selected.id;
    let confirmation: string | null = null;
    if (operation === "erase-test") {
      if (!testPreview?.marked || testPreview.blocked) return;
      confirmation = window.prompt("This permanently erases the previewed test records and the sign-in account. Type DELETE TEST DATA.");
      if (confirmation !== "DELETE TEST DATA") return;
    } else if (selectedAccountType !== "official" ||
      !window.confirm(`Permanently remove ${selected.full_name || selected.email || "this member"} and their sign-in account? Financial history is retained.`)) {
      return;
    }
    setDeleting(true);
    setNotice("");
    try {
      const url = `/api/admin/members/${encodeURIComponent(id)}?operation=${operation}`;
      const response = await fetch(url, {
        method: "DELETE",
        ...(confirmation ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirmation }) } : {}),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error || "The member account could not be deleted.");
      setMembers(current => current.filter(member => member.id !== id));
      setTestAccountIds(current => current?.filter(memberId => memberId !== id) ?? null);
      setSelected(current => current?.id === id ? null : current);
      setMemberTestPreview(null);
      window.dispatchEvent(new Event("club-members-changed"));
      setPageNotice(result?.auditWarning || (operation === "erase-test" ? "Test account and test records erased." : "Member account deleted."));
    } catch (failure) {
      setMemberTestPreview(null);
      setNotice(failure instanceof Error ? failure.message : "The member account could not be deleted.");
    } finally {
      setDeleting(false);
    }
  }

  return <>
    <div className="membership-toolbar"><div><h2>Membership overview</h2><p>Manage accounts, club positions and access.</p></div></div>
    <section className="premium-kpis membership-kpis" aria-label="Membership summary">{[["Total accounts",members.length],["Active / dues paid",members.filter(m=>["Active","Dues Paid"].includes(m.membership_status||"")).length],["Pending",members.filter(m=>m.membership_status==="Pending").length],["Administrators",members.filter(m=>m.role==="admin").length]].map(([label,count])=><div className="premium-kpi" key={label}><small>{label}</small><strong>{count}</strong></div>)}</section>
    {pageNotice && <p role="status" className="mb-5 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{pageNotice}</p>}
    <section className="pd-invite membership-invite mb-6 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="font-semibold">Add a member</h3><p className="mt-1 text-sm text-slate-600">Send a secure invitation email so they can activate their account and complete their profile.</p></div>
        <button type="button" aria-expanded={inviteOpen} aria-controls="invite-member-form" className="btn btn-primary" onClick={() => { setInviteOpen((value) => !value); setInviteError(""); }}><UserPlus size={17} aria-hidden="true"/>{inviteOpen ? "Close invite form" : "Invite member"}</button>
      </div>
      <form id="invite-member-form" ref={inviteFormRef} hidden={!inviteOpen} onSubmit={inviteMember} className={`mt-5 gap-4 border-t border-amber-200 pt-5 sm:grid-cols-3 ${inviteOpen ? "grid" : ""}`}>
        <label className="text-sm font-medium">Full name<input className="field mt-2" autoComplete="name" required minLength={2} maxLength={160} value={inviteName} onChange={(event) => setInviteName(event.target.value)}/></label>
        <label className="text-sm font-medium">Email address<input className="field mt-2" type="email" autoComplete="email" required maxLength={254} value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)}/></label>
        <label className="text-sm font-medium">Phone number<input className="field mt-2" type="tel" autoComplete="tel" maxLength={40} value={invitePhone} onChange={(event) => setInvitePhone(event.target.value)}/></label>
        <label className="text-sm font-medium">Account type
          <select className="field mt-2" value={inviteAccountType} onChange={event => setInviteAccountType(event.target.value === "test" ? "test" : "official")}>
            <option value="official">Official</option>
            <option value="test">Test</option>
          </select>
        </label>
        {inviteError && <p className="sm:col-span-3 rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{inviteError}</p>}
        {inviteSuccess && <p className="sm:col-span-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800" role="status">{inviteSuccess}</p>}
        <div className="sm:col-span-3"><button disabled={inviting} className="btn btn-primary disabled:opacity-60">{inviting ? "Sending invitation…" : "Create member & send invitation"}</button></div>
      </form>
    </section>

    <div className="pd-section-head membership-register-head"><div><h2>Membership register</h2><p>Search and manage the club directory.</p></div></div><div className="portal-filterbar mb-5">
      <div className="portal-search-field relative flex-1"><Search size={17} aria-hidden="true" className="text-slate-500"/><label className="sr-only" htmlFor="member-search">Search members by name, email, or phone</label><input ref={searchInputRef} id="member-search" type="search" className="field" placeholder="Name, contact or position…" value={search} onChange={(event) => setSearch(event.target.value)}/></div>
      <div className="relative"><label className="sr-only" htmlFor="member-status-filter">Filter members by status</label><select id="member-status-filter" className="field pr-9 sm:min-w-44" value={status} onChange={(event) => setStatus(event.target.value)}><option>All</option><option>Active</option><option>Dues Paid</option><option>Pending</option><option>Suspended</option><option>Rejected</option></select><ChevronDown size={15} aria-hidden="true" className="pointer-events-none absolute right-3 top-4 text-slate-500"/></div>
      <select aria-label="Filter club position" className="field" value={position} onChange={e => setPosition(e.target.value)}><option value="">All club positions</option>{positions.map(p => <option key={p}>{p}</option>)}</select>
      <select aria-label="Filter account type" className="field" value={typeFilter} disabled={testAccountIds === null} onChange={event => setTypeFilter(event.target.value)}><option value="">All account types</option><option value="official">Official</option><option value="test">Test</option></select>
      <button type="button" className="portal-clear-filter" onClick={() => {setSearch("");setStatus("All");setPosition("");setTypeFilter("");}}>Reset</button>
      <span className="portal-result-count" aria-live="polite">{filtered.length} of {members.length} members</span>
    </div>
    <div className="portal-table-shell member-management-table overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">Club members and their membership status</caption><thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-700"><tr><th scope="col" className="px-4 py-4">Member</th><th scope="col" className="px-4 py-4">Contact</th><th scope="col" className="px-4 py-4">Joined</th><th scope="col" className="px-4 py-4">Status</th><th scope="col" className="px-4 py-4">Action</th></tr></thead><tbody>{filtered.map((member) => <tr key={member.id} className="border-t border-slate-100"><td data-label="Member" className="px-4 py-4"><Link href={`/members/${member.id}`} className="font-semibold text-[#102b3f] hover:text-[#075e4b] hover:underline">{member.full_name || "Name not set"}</Link><div className="mt-1"><span className="club-position-badge">{displayClubPosition(member.club_position)}</span></div><div className="mt-1 text-xs text-slate-500">{member.role === "admin" ? "Administrator access" : "Member access"}{testAccountIds !== null && <> · {testAccountIds.includes(member.id) ? "Test account" : "Official account"}</>}</div></td><td data-label="Contact" className="px-4 py-4"><div>{member.email || "—"}</div><div className="mt-1 text-xs text-slate-500">{member.phone || "No phone"}</div></td><td data-label="Joined" className="px-4 py-4 text-slate-700">{member.join_date || "—"}</td><td data-label="Status" className="px-4 py-4"><span className="membership-status" data-status={member.membership_status||"Pending"}>{member.membership_status || "Pending"}</span></td><td data-label="Action" className="px-4 py-4"><div className="flex items-center gap-3"><Link href={`/members/${member.id}`} className="font-semibold text-[#075e4b] hover:underline">Profile</Link><button type="button" className="font-semibold text-[#075e4b] hover:underline" onClick={(event) => { manageTriggerRef.current = event.currentTarget; setMemberTestPreview(null); setShowDeleteOptions(false); setSelected({ ...member }); setNotice(""); }}>Manage</button></div></td></tr>)}{filtered.length === 0 && <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-600">No members match your search.</td></tr>}</tbody></table></div>

    {selected && <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain bg-[#102b3f]/70 p-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[calc(0.5rem+env(safe-area-inset-bottom))] sm:items-center sm:p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}><div ref={dialogRef} className="membership-dialog my-auto w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl bg-white p-4 shadow-2xl sm:p-6" style={{ maxHeight: "calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 1rem)" }} role="dialog" aria-modal="true" aria-labelledby="manage-member-title" tabIndex={-1}>
      <div className="flex items-start justify-between"><div><div className="eyebrow">Member record</div><h3 id="manage-member-title" className="serif mt-1 text-2xl text-[#102b3f]">{selected.full_name || "Member"}</h3><p className="mt-1 text-sm text-slate-600">{selected.email}</p></div><button type="button" className="rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100" onClick={() => setSelected(null)} aria-label="Close dialog">✕</button></div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium">Membership status<select className="field mt-2" value={selected.membership_status || "Pending"} onChange={(event) => setSelected({ ...selected, membership_status: event.target.value })}><option>Pending</option><option>Active</option><option>Dues Paid</option><option>Suspended</option><option>Rejected</option></select></label><label className="text-sm font-medium">System access<select className="field mt-2" disabled={selected.id === currentUserId} value={selected.role} onChange={(event) => setSelected({ ...selected, role: event.target.value })}><option value="member">Member</option><option value="admin">Administrator</option></select>{selected.id === currentUserId && <span className="mt-1 block text-xs text-slate-400">Your own administrator role cannot be changed here.</span>}</label></div>
      <div className="mt-5 rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600"><p><strong>Phone:</strong> {selected.phone || "Not provided"}</p><p><strong>Join date:</strong> {selected.join_date || "Not recorded"}</p><p className="mt-2 text-xs text-slate-400">Deleting a member permanently removes their sign-in account and profile. Financial and approval history is retained.</p></div>
      {selected.id!==currentUserId&&<section className="mt-5 rounded-xl border border-amber-300 p-4 space-y-3"><h3 className="font-semibold">Account type and cleanup</h3>
        <label className="block text-sm font-medium">
          Account type
          <select
            className="field mt-2"
            value={selectedAccountType}
            disabled={testBusy || deleting || saving || !selectedAccountType}
            onChange={event => void testAction(event.target.value === "test" ? "mark" : "unmark")}
          >
            {!selectedAccountType && <option value="">Load current account type</option>}
            <option value="official">Official</option>
            <option value="test" disabled={members.find(member => member.id === selected.id)?.role !== "member"}>Test</option>
          </select>
        </label>
        <p className="text-sm">Test accounts are excluded from official reporting and follow the test expiry settings. Ordinary deletion retains ledger history.</p>
        {selectedAccountType === "test" && <TestAccountControls key={selected.id} memberId={selected.id} disabled={testBusy || deleting || saving || showDeleteOptions} />}
        {!selectedAccountType && (
          <button type="button" className="btn btn-outline" disabled={testBusy || deleting || saving} onClick={() => void testAction("preview")}>Load account type</button>
        )}
      </section>}

      {showDeleteOptions && (
        <section className="mt-5 space-y-3 rounded-xl border border-red-200 p-4" aria-labelledby="delete-member-heading">
          <h3 id="delete-member-heading" className="font-semibold">Delete account</h3>
          {selectedAccountType === "official" && (
            <>
              <p className="text-sm">Remove the sign-in account and retain its financial history.</p>
              <button type="button" className="btn border border-red-300 !text-red-700" disabled={deleting || testBusy || saving} onClick={() => void deleteMember("remove")}>Remove account</button>
            </>
          )}
          {selectedAccountType !== "official" && (
            <>
              {!testPreview && (
                <button type="button" className="btn btn-outline" disabled={testBusy || deleting || saving} onClick={() => void testAction("preview")}>Review linked records</button>
              )}
              {testPreview?.marked && (
                <>
                  <p className="text-sm">Erase the sign-in account and the linked test records listed below.</p>
                  <dl className="grid grid-cols-2 gap-2 text-sm">
                    {[
                      ["Ledger entries", testPreview.ledger_entries],
                      ["Cash removed", "₦" + Number(testPreview.cash_removed).toLocaleString("en-NG")],
                      ["Outstanding removed", "₦" + Number(testPreview.dues_removed).toLocaleString("en-NG")],
                      ["Refunds", testPreview.refunds],
                      ["Payment submissions", testPreview.submissions],
                      ["Contributions", testPreview.contributions],
                      ["Attendance", testPreview.attendance],
                      ["RSVPs", testPreview.rsvps],
                      ["Progress records", testPreview.progress],
                      ["Notifications", testPreview.notifications],
                    ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd className="font-semibold">{value}</dd></div>)}
                  </dl>
                  {testPreview.blocked ? (
                    <div role="alert" className="text-sm">
                      <strong>Cleanup requires review</strong>
                      <ul className="mt-2 list-disc pl-5">
                        {(testPreview.blocking_reasons?.length ? testPreview.blocking_reasons : ["Protected or shared records require review."]).map(reason => <li key={reason}>{reason}</li>)}
                      </ul>
                    </div>
                  ) : (
                    <button type="button" className="btn border border-red-300 !text-red-700" disabled={testBusy || deleting || saving} onClick={() => void deleteMember("erase-test")}>Erase test account and its records</button>
                  )}
                </>
              )}
            </>
          )}
          <button type="button" className="btn btn-outline" disabled={deleting} onClick={() => setShowDeleteOptions(false)}>Cancel deletion</button>
        </section>
      )}
      {notice && <p className="mt-3 text-sm text-slate-600" role="status">{notice}</p>}
      <div className="mt-6 flex flex-wrap justify-between gap-3"><button type="button" disabled={deleting || testBusy || saving || showDeleteOptions || selected.role !== "member" || selected.id === currentUserId} title={selected.id === currentUserId ? "You cannot delete your own account here." : selected.role !== "member" ? "Demote this administrator before deleting the account." : undefined} className="btn border border-red-200 !text-red-700 hover:bg-red-50 disabled:opacity-50" onClick={() => { setShowDeleteOptions(true); if (selectedAccountType !== "official") void testAction("preview"); }}>{deleting ? "Deleting…" : "Delete member"}</button><div className="flex gap-3"><button type="button" disabled={saving || deleting} className="btn btn-outline" onClick={() => setSelected(null)}>Close</button><button type="button" disabled={saving || deleting} className="btn btn-primary" onClick={() => void saveStatus()}>{saving ? "Saving…" : "Save changes"}</button></div></div>
    </div></div>}
  </>;
}
