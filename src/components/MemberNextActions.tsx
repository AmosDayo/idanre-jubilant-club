import Link from "next/link";
import { ArrowRight, CalendarDays, HeartHandshake, ClipboardCheck, UserRound, Vote, Wallet } from "lucide-react";
import { SiteText } from "./SiteLanguage";

type Item = { id: string; title: string };
type Props = {
  profileHref?: string;
  balance?: string;
  event?: Item;
  election?: Item;
  welfare?: boolean;
  personalTasks?: number;
  premium?: boolean;
  meetingTasks?: number;
  overdueMeetingTasks?: number;
  partial: boolean;
};

export default function MemberNextActions({ profileHref, balance, event, election, welfare, meetingTasks, overdueMeetingTasks, partial, personalTasks, premium = false }: Props) {
  const actions = [
    (meetingTasks ?? 0) > 0 ? { label: (overdueMeetingTasks ?? 0) > 0 ? "Review overdue meeting actions" : "Review meeting actions", href: premium ? "/dashboard/actions#meeting-actions" : "/dashboard#meeting-actions", detail: String((overdueMeetingTasks ?? 0) > 0 ? overdueMeetingTasks : meetingTasks), Icon: ClipboardCheck } : undefined,
    (personalTasks ?? 0) > 0 ? { label: "Review personal actions", href: "/dashboard/actions", detail: String(personalTasks), Icon: ClipboardCheck } : undefined,
    profileHref && { label: "Complete your profile", href: profileHref, Icon: UserRound },
    election && { label: "Cast your vote", href: "/dashboard/elections#contest-" + election.id, detail: election.title, Icon: Vote },
    balance && { label: "Review outstanding dues", href: "/dashboard/ledger", detail: balance, Icon: Wallet },
    event && { label: "Respond to an event", href: "/events#event-" + event.id, detail: event.title, Icon: CalendarDays },
    welfare && { label: "Check your welfare request", href: "/dashboard/office/welfare#welfare-history", Icon: HeartHandshake },
  ].filter(item => item !== undefined && item !== "" && item !== false);

  return (
    <section id={premium?"meeting-actions":undefined} className={premium?"md-panel md-attention":"my-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6"} aria-labelledby="member-next-actions">
      <div className={premium?"md-section-head":""}><div>{premium&&<span className="md-overline">YOUR NEXT STEPS</span>}<h2 id="member-next-actions" className="serif text-2xl"><SiteText>{premium?"Requires your attention":"Up next for you"}</SiteText></h2></div>{premium&&<span className="md-action-count">{actions.length} {actions.length===1?"item":"items"}</span>}</div>
      {partial && <p role="status" className="mt-2 text-sm"><SiteText>Some actions are temporarily unavailable.</SiteText></p>}
      {!actions.length && !partial && <p className="mt-2"><SiteText>You’re all caught up.</SiteText></p>}
      {actions.length > 0 && <ul className={premium?"md-action-list":"mt-3 grid gap-2 sm:grid-cols-2"}>
        {actions.map(({ label, href, Icon, detail }) => (
          <li key={href} className="min-w-0">
            <Link href={href} className={premium?"md-action-link":"flex min-h-12 items-center gap-3 rounded-xl border border-slate-200 p-3 hover:underline focus-visible:outline focus-visible:outline-2"}>
              <span className={premium?"md-icon":"shrink-0 text-emerald-700"}><Icon size={20} aria-hidden="true"/></span>
              <span className="min-w-0 flex-1 break-words"><strong><SiteText>{label}</SiteText></strong>{detail && <span className={premium?"md-action-detail":"block text-sm text-slate-700"}>{detail}</span>}</span>
              <ArrowRight size={16} aria-hidden="true" className="shrink-0" />
            </Link>
          </li>
        ))}
      </ul>}
    </section>
  );
}
