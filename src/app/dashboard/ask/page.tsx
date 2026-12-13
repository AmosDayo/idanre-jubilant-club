import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import RoleNavigation from "@/components/RoleNavigation";
import {
  ledger,
  sum,
  cash,
  sign,
  today,
  money,
  type Snapshot,
} from "../finance/ledger";
import AnswerBox from "./AnswerBox";
export const metadata = { title: "Ask Jubilant | Idanre Jubilant Club" };
export default async function Ask() {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect("/login");
  const [
    { data: raw },
    { data: office },
    { data: docs },
    { data: news },
    { data: events },
  ] = await Promise.all([
    db.rpc("finance_read"),
    db.rpc("club_overview"),
    db
      .from("club_resources")
      .select("title,category,description,url")
      .order("created_at", { ascending: false }),
    db
      .from("announcements")
      .select("title,body")
      .order("published_at", { ascending: false })
      .limit(50),
    db
      .from("events")
      .select("title,event_date")
      .is("cancelled_at", null)
      .gte("event_date", new Date().toISOString())
      .order("event_date")
      .limit(3),
  ]);
  if (!raw || !office)
    return (
      <main className="p-8">
        Active membership or verified administrator access required.{" "}
        <a className="underline" href="/dashboard">
          Back to dashboard
        </a>
      </main>
    );
  const data = raw as Snapshot;
  const { bills, loans, live } = ledger(data);
  const mine = bills.filter((b) => b.id === user.id),
    remain = (rows: typeof bills) =>
      rows.reduce((a, b) => a + b.due - b.paid, 0);
  const officePath = "/dashboard/office/",
    f = "/dashboard/finance";
  const summaries = [
    ...(!data.admin
      ? [
          {
            title: "How much do I owe?",
            text: mine.length
              ? money(remain(mine)) +
                " outstanding across your shared billing records. Paid " +
                money(mine.reduce((a, b) => a + b.paid, 0)) +
                "."
              : "No charges recorded for you in the shared ledger.",
            keywords:
              "personal my me balance owe owing outstanding debt paid payments dues",
            href: "/dashboard/ledger",
          },
        ]
      : []),
    {
      title: "What is the club cash balance?",
      text: live.length
        ? money(sum(live, cash)) +
          " recorded cash balance. Check reconciliation for the latest statement."
        : "No shared entries yet.",
      keywords: "cash bank liquidity",
      href: f,
    },
    {
      title: "What are the club’s outstanding dues?",
      text:
        money(remain(bills)) + " across all billed months, including levies.",
      keywords: "club total outstanding debt arrears unpaid members dues",
      href: f + "/outstanding",
    },
    {
      title: "How much is invested?",
      text:
        money(loans.reduce((a, l) => a + l.balance, 0)) +
        " principal outstanding. " +
        loans.filter((l) => l.balance).length +
        " investments with a balance.",
      keywords: "investment portfolio invested capital principal",
      href: f + "/investments",
    },
    {
      title: "Which investments mature within 90 days?",
      text:
        loans
          .filter(
            (l) =>
              l.balance &&
              l.maturity! >= today() &&
              Date.parse(l.maturity!) - Date.parse(today()) <= 90 * 86400000,
          )
          .map((l) => l.note + " · " + l.maturity + " · " + money(l.balance))
          .join("\n") || "No active investment matures within 90 days.",
      keywords: "maturing mature maturity next months",
      href: f + "/investments",
    },
    {
      title: "When is the next event?",
      text:
        events
          ?.map(
            (e) =>
              e.title +
              " · " +
              new Date(e.event_date).toLocaleString("en-GB", {
                timeZone: "Africa/Lagos",
              }) +
              " WAT",
          )
          .join("\n") || "No upcoming events available.",
      keywords: "calendar event next rsvp",
      href: "/events",
    },
    ...Array.from(
      new Set([today().slice(0, 4), ...live.map((e) => e.day.slice(0, 4))]),
    )
      .sort()
      .reverse()
      .flatMap((year) =>
        [false, true].map((w) => {
          const rows = live.filter(
            (e) =>
              e.day.startsWith(year) && (!w || e.note.startsWith("[Welfare] ")),
          );
          return {
            title:
              (w ? "Welfare fund" : "Club income and expenses") + " · " + year,
            text:
              "Income " +
              money(sum(rows.filter((e) => sign[e.kind] === 1))) +
              " · Expenses " +
              money(sum(rows.filter((e) => sign[e.kind] === -1))) +
              ". Excludes principal transfers.",
            keywords:
              (w ? "welfare" : "financial report annual") +
              " spending spent income expenses expenditure " +
              year,
            href: f + (w ? "/welfare" : "/reports"),
          };
        }),
      ),
    ...(
      office.cases as {
        kind: string;
        detail: string;
        response: string;
        day: string;
      }[]
    )
      .filter((c) => ["Meeting", "Project", "Poll"].includes(c.kind))
      .map((c) => ({
        title: c.kind + " · " + c.day,
        text: [c.detail, c.response].filter(Boolean).join("\n"),
        keywords:
          c.kind === "Meeting"
            ? "meetings minutes agenda resolution decisions"
            : c.kind,
        href:
          officePath +
          { Meeting: "meetings", Poll: "polls", Project: "projects" }[c.kind],
      })),
    ...(docs || [])
      .filter((d) => /^https?:\/\//i.test(d.url))
      .map((d) => ({
        title: d.title,
        text: d.description || "Open the document to read the full text.",
        keywords: d.category + " document",
        href: d.url,
      })),
    ...(news || []).map((n) => ({
      title: n.title,
      text: n.body,
      keywords: "announcement updates",
      href: "/updates",
    })),
  ];
  return (
    <>
      <RoleNavigation role={data.admin ? "admin" : "member"} userId={user.id} />
      <AnswerBox records={summaries} />
    </>
  );
}
