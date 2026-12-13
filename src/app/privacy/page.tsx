import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
export const metadata = {
  title: "Membership & privacy | Idanre Jubilant Club",
};
export default async function Privacy() {
  const db = await createClient();
  const { data } = await db.from("club_identity").select("info").maybeSingle();
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-6 py-14">
      <Link href="/">← Idanre Jubilant Club</Link>
      <h1 className="serif text-4xl">Membership & privacy</h1>
      <h2 className="text-xl font-semibold">Applications and profiles</h2>
      <p>
        Administrators review your application. Your email and phone are used
        for membership administration. Choose which optional profile details
        appear in the member directory in Settings.
      </p>
      <h2 className="text-xl font-semibold">Financial transparency</h2>
      <p>
        Approved members and verified administrators can read and export shared
        ledger entries, including member names, membership numbers, charges,
        payments, balances and transaction notes. Directory preferences do not
        hide those records. All active members and verified administrators can
        see membership numbers, joining dates, attendance, club service, dues,
        historical contributions and outstanding balances. Personal sharing
        choices do not hide official records. Historical receipts are displayed
        separately from ledger payments. Receipt references, private documents,
        emergency contacts, medical information and ballot choices are excluded
        from shared profiles. Only the day and month of a birthday are shown
        after opt-in. Posted entries are retained for audit. Corrections use
        reversals.
      </p>
      <h2 className="text-xl font-semibold">Help and corrections</h2>
      <p>
        Use Club office to dispute an entry or request welfare support. Only
        include the information needed for review. Payment disputes go to the
        Financial Secretary and welfare requests to the Welfare Officer. Never
        enter banking credentials or medical details.
      </p>
      {data?.info?.email && (
        <a href={"mailto:" + data.info.email}>{data.info.email}</a>
      )}
      <div>
        <Link href="/signup" className="btn btn-primary">
          Apply for membership
        </Link>
      </div>
    </main>
  );
}
