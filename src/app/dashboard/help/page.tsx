import MemberWelcomeGuide from "@/components/MemberWelcomeGuide";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import RoleNavigation from "@/components/RoleNavigation";

const helpTopics = [
  ["How do I check my dues?", "Open your statement to see outstanding dues and levies.", "/dashboard/ledger", "My statement"],
  ["How do I submit a payment?", "Make your bank payment first. Enter the amount, date and reference, select the obligation and submit for verification.", "/dashboard/payments", "Submit payment"],
  ["How do I make text easier to read?", "Open accessibility preferences to adjust text size, contrast and motion.", "/dashboard/settings", "Accessibility settings"],
  ["How do I see club announcements?", "Open notifications or announcements to see updates.", "/dashboard/notifications", "Notifications"],
  ["How do I recover my password?", "Use password recovery and follow the email instructions.", "/forgot-password", "Reset password"],
];

export default async function HelpPage() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await db.from("profiles").select("role").eq("id", user.id).single();
  if (!profile) redirect("/login");

  return (
    <>
      <RoleNavigation role={profile.role} userId={user.id} />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-5xl px-4 py-7 sm:px-6 sm:py-10">
        <header className="rounded-3xl bg-[#102b3f] px-5 py-6 text-white sm:px-8 sm:py-8">
          <h1 className="serif text-3xl sm:text-4xl">Help using Jubilant</h1>
          <p className="mt-2 max-w-prose leading-6 text-slate-200">Find help with dues, payments, accessibility and your member account.</p>
        </header>
        <MemberWelcomeGuide memberId={user.id} />
        <section aria-labelledby="help-questions" className="panel mt-5 p-4 sm:p-6">
          <h2 id="help-questions" className="mb-3 text-2xl">Common questions</h2>
          <div className="divide-y divide-slate-200">
            {helpTopics.map(([question, answer, href, label]) => (
              <details key={question}>
                <summary className="min-h-11 cursor-pointer py-3 font-semibold">{question}</summary>
                <div className="pb-4">
                  <p className="mb-3 max-w-prose leading-6">{answer}</p>
                  <Link className="btn btn-outline min-h-11" href={href}>{label}</Link>
                </div>
              </details>
            ))}
          </div>
        </section>
        <section aria-labelledby="help-contact" className="panel mt-5 p-4 sm:p-6">
          <h2 id="help-contact" className="text-2xl">Need more help?</h2>
          <div className="mt-3 flex flex-wrap gap-3">
            <Link className="btn btn-primary min-h-11" href="/dashboard/ask">Ask Jubilant</Link>
            <Link className="btn btn-outline min-h-11" href="/club/contact">Contact the club</Link>
            <a className="btn btn-outline min-h-11" href="/ijc-public-guide.html">Offline public help guide</a>
          </div>
        </section>
      </main>
    </>
  );
}
