import PublicContactIconLink from "@/components/PublicContactIconLink";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
export const metadata = {
  title: "Membership & privacy | Idanre Jubilant Club",
};
export default async function Privacy() {
  const db = await createClient();
  const { data } = await db.from("club_identity").select("info").maybeSingle();
  return (
    <div className="public-site">
      <header className="public-page-heading text-white">
        <div className="public-content-width">
          <Link className="public-back-link" href="/">← Idanre Jubilant Club</Link>
          <h1 className="serif mt-3">Membership &amp; privacy</h1>
        </div>
      </header>
      <main className="public-content-width public-privacy">
        <nav aria-label="On this page" className="public-privacy-nav">
          <p>On this page</p>
          <ul>
            <li><a href="#applications">Applications and profiles</a></li>
            <li><a href="#financial-transparency">Financial transparency</a></li>
            <li><a href="#help-and-corrections">Help and corrections</a></li>
          </ul>
        </nav>
        <div className="public-privacy-copy">
          <section id="applications" aria-labelledby="applications-title" className="public-privacy-card">
            <h2 id="applications-title">Applications and profiles</h2>
            <p>Administrators review your application. Your email and phone are used
              for membership administration. Choose which optional profile details
              appear in the member directory in Settings.</p>
          </section>
          <section id="financial-transparency" aria-labelledby="financial-transparency-title" className="public-privacy-card">
            <h2 id="financial-transparency-title">Financial transparency</h2>
            <p>Approved members and verified administrators can read and export shared
              ledger entries, including member names, membership numbers, charges,
              payments, balances and transaction notes. Directory preferences do not
              hide those records.</p>
            <p>All active members and verified administrators can
              see membership numbers, joining dates, attendance, club service, dues,
              historical contributions and outstanding balances. Personal sharing
              choices do not hide official records. Historical receipts are displayed
              separately from ledger payments.</p>
            <p>Receipt references, private documents,
              emergency contacts, medical information and ballot choices are excluded
              from shared profiles. Birthday celebrations share only your name, day and month with eligible club members. New applicants are offered sharing by default with an explicit choice to decline; previous choices are preserved. You may change sharing and birthday notification preferences at any time. Previous notices may remain in recipients’ history. Birth year and age are not shared. Posted entries are retained for audit. Corrections use
              reversals.</p>
          </section>
          <section id="help-and-corrections" aria-labelledby="help-and-corrections-title" className="public-privacy-card">
            <h2 id="help-and-corrections-title">Help and corrections</h2>
            <p>Use Club office to dispute an entry or request welfare support. Only
              include the information needed for review. Payment disputes go to the
              Financial Secretary and welfare requests to the Welfare Officer. Never
              enter banking credentials or medical details.</p>
          </section>
          <div className="public-privacy-actions">
            {data?.info?.email && (
              <PublicContactIconLink email={data.info.email.trim()} label="Email the club about privacy" />
            )}
            <Link href="/signup" className="btn btn-primary">Apply for membership</Link>
          </div>
        </div>
      </main>
    </div>
  );
}
