"use client";
import { createClient } from "@/lib/supabase/client";
import { signedAvatarUrl } from "@/lib/supabase/avatars";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  House,
  Wallet,
  Moon,
  Sun,
  Search,
  Users,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
  Bell,
  ChevronDown,
  X,
} from "lucide-react";
import { useUnreadNotificationCount } from "@/hooks/useUnreadNotificationCount";
import SignOutButton from "./SignOutButton";

const office = "/dashboard/office",
  finance = "/dashboard/finance";
export default function PortalNav({
  admin = false,
  userId,
}: {
  admin?: boolean;
  userId?: string;
}) {
  const path = usePathname(),
    unread = useUnreadNotificationCount(userId);
  const [small, collapse] = useState(false),
    [open, toggle] = useState(false);
  const home = admin ? "/admin" : "/dashboard";
  useEffect(() => {
    toggle(false);
  }, [path]);
  useEffect(() => {
    collapse(localStorage.getItem("ijc-nav") === "small");
  }, []);

  const [dark, theme] = useState(false),
    [active, badge] = useState(0),
    [role, assign] = useState(""),
    [avatar, photo] = useState(""),
    [name, identify] = useState(""),
    [q, search] = useState(""),
    [hits, results] = useState<string[][]>([]);
  const election = "/dashboard/elections";
  useEffect(() => {
    const db = createClient();
    let alive = true;
    theme(localStorage.getItem("ijc-theme") === "dark");
    async function refresh() {
      const { data } = await db.rpc("election_list");
      if (alive)
        badge(
          data?.elections?.filter(
            (e: { phase: string }) => e.phase === "Voting",
          ).length || 0,
        );
    }
    void refresh();
    const timer = setInterval(refresh, 60000);
    void (async () => {
      const id = userId || (await db.auth.getUser()).data.user?.id;
      if (!id) return;
      const { data } = await db
        .from("profiles")
        .select("full_name,avatar_url")
        .eq("id", id)
        .single();
      const url = await signedAvatarUrl(db, data?.avatar_url);
      const officer = await db.rpc("portal_role");
      if (alive) {
        assign(officer.data || "");
        identify(data?.full_name || "Account");
        photo(url || "");
      }
    })();
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [userId]);
  useEffect(() => {
    const term = q.trim().toLowerCase();
    results([]);
    if (term.length < 2) return;
    let current = true;
    const timer = setTimeout(async () => {
      const db = createClient();
      const [docs, events, news, people, meetings] = await Promise.all([
        db.from("club_resources").select("title,category"),
        db.from("events").select("title").is("cancelled_at", null),
        db.from("announcements").select("title"),
        db.rpc("club_roster"),
        db.rpc("portal_topics"),
      ]);
      const matches: string[][] = [];
      for (const r of docs.data || [])
        matches.push([r.title, "/resources?q=" + encodeURIComponent(r.title)]);
      for (const r of events.data || []) matches.push([r.title, "/events"]);
      for (const r of news.data || []) matches.push([r.title, "/updates"]);
      for (const r of people.data || [])
        matches.push([r.name, "/members/" + r.id]);
      for (const r of meetings.data || [])
        matches.push([r.label, office + "/" + r.kind.toLowerCase() + "s"]);
      if (current)
        results(
          matches
            .filter(([label]) => label?.toLowerCase().includes(term))
            .slice(0, 10),
        );
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [q]);
  const groups: Record<string, string[][]> = {
    "Club finances": [
      ["Financial overview", finance],
      ["Member statements", finance + "/members"],
      ["Financial register", finance + "/register"],
      ...(!admin
        ? [
            ["My statement", finance + "/mine"],
            ["Personal archive", "/dashboard/ledger"],
          ]
        : []),
      ["Income & expenditure", finance + "/transactions"],
      ["Investment portfolio", finance + "/investments"],
      ["Financial reports", finance + "/reports"],
      ["Payment disputes", office + "/disputes"],
    ],
    Membership: [
      ["Members directory", "/members"],
      ["Accountability", "/dashboard/accountability"],
      ["Executive committee", "/club/leadership"],
      ["Membership status", "/dashboard/community"],
      ["Birthdays & celebrations", "/dashboard/community#birthdays"],
    ],
    "Club activities": [
      ["Meetings", office + "/meetings"],
      ["Attendance", "/dashboard/community#attendance"],
      ["Events calendar", "/events"],
      ["Announcements", "/updates"],
      ["Community projects", office + "/projects"],
    ],
    "Elections & voting": [
      ["Active elections", election],
      ["Candidate nominations", election + "?view=Nominations"],
      ["Secret ballot", election + "?view=Voting"],
      ["Election results", election + "?view=Published"],
      ["Polls & resolutions", office + "/polls"],
      ["Election history", election + "?view=history"],
    ],
    Welfare: [
      ["Fund overview", finance + "/welfare"],
      ["Contributions", finance + "/welfare#contributions"],
      ["Requests & benefit history", office + "/welfare"],
    ],
    Documents: [
      ["Constitution", "/resources?q=constitution"],
      ["Meeting minutes", office + "/meetings"],
      ["Financial reports", finance + "/reports"],
      ["Policies & guidelines", "/resources?q=polic"],
      ["Document archive", "/resources"],
    ],
    "Club office": [
      ["Office & verification", office],
      ["Budgets", office + "/budgets"],
    ],
    ...(admin ||
    [
      "Financial Secretary",
      "Treasurer",
      "President",
      "Auditor",
      "Welfare Officer",
    ].includes(role)
      ? {
          Administration: [
            ...(admin
              ? [
                  ["Applications", "/admin/applications"],
                  ["Manage members", "/admin/members"],
                  ["Roles & permissions", office + "/roles"],
                  ["Manage events", "/admin/events"],
                  ["Communications", "/admin/announcements"],
                  ["Manage documents", "/admin/resources"],
                  ["Election management", election],
                  ["Secretary access", finance + "/manage"],
                  ["Audit trail", "/admin/audit-log"],
                  ["Club details", office + "/website"],
                  ["Content management", "/admin/content"],
                  ["Media", "/admin/media"],
                  ["System settings", "/admin/settings"],
                ]
              : []),
            ...(role === "Financial Secretary"
              ? [
                  ["Post entries", finance + "/manage"],
                  ["Billing", office + "/billing"],
                ]
              : []),
            ...(role === "Auditor"
              ? [
                  ["Audit trail", office + "/audit"],
                  ["Election review", election],
                ]
              : []),
            ...(role === "Welfare Officer"
              ? [["Welfare requests", office + "/welfare"]]
              : []),
            ...([
              "Financial Secretary",
              "Treasurer",
              "President",
              "Auditor",
            ].includes(role)
              ? [["Expense approvals", office + "/approvals"]]
              : []),
          ],
        }
      : {}),
    "My account": admin
      ? [["Settings", "/admin/settings"]]
      : [
          ["Profile", "/members/" + userId],
          ["Settings", "/dashboard/settings"],
          ["Notifications (" + unread + ")", "/dashboard/notifications"],
        ],
  };
  const links = Object.values(groups).flat();
  const suggestions = [
    ...links.filter(([label]) =>
      label.toLowerCase().includes(q.trim().toLowerCase()),
    ),
    ...hits,
  ];
  const crumb =
    links.find(([, href]) => href === path)?.[0] ||
    path.split("/").pop()?.replaceAll("-", " ");
  const shortcuts = [
    ["Home", home, House],
    ["Finances", finance, Wallet],
    ["Ask AI", "/dashboard/ask", Sparkles],
    ["Members", "/members", Users],
  ] as const;
  return (
    <div
      className={
        "ijc-nav " +
        (dark ? "night " : "") +
        (small ? "compact " : "") +
        (open ? "expanded" : "")
      }
      onKeyDown={(e) => {
        if (e.key === "Escape") toggle(false);
      }}
    >
      <div className="portal-bar">
        <Link href={home}>Home</Link>
        {path !== home && (
          <span className="truncate capitalize"> / {crumb}</span>
        )}
        <div className="portal-search">
          <Search size={16} />
          <input
            aria-label="Search club records"
            placeholder="Search club"
            value={q}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") search("");
            }}
          />
          {q.trim() && (
            <div>
              {suggestions.length
                ? suggestions.map(([label, href], i) => (
                    <Link key={i} href={href} onClick={() => search("")}>
                      {label}
                    </Link>
                  ))
                : "No matches yet"}
            </div>
          )}
        </div>
        {active > 0 && (
          <Link className="live-vote" href={election + "?view=Voting"}>
            {active} live
          </Link>
        )}
        <button
          aria-label={dark ? "Light mode" : "Dark mode"}
          onClick={() => {
            localStorage.setItem("ijc-theme", dark ? "light" : "dark");
            theme(!dark);
          }}
        >
          {dark ? <Sun size={19} /> : <Moon size={19} />}
        </button>
        <Link
          title={name || "Account"}
          aria-label="Account settings"
          className="portal-avatar"
          style={avatar ? { backgroundImage: "url(" + avatar + ")" } : {}}
          href={admin ? "/admin/settings" : "/dashboard/settings"}
        >
          {!avatar && (name[0] || "IJ")}
        </Link>
      </div>
      {open && (
        <button
          className="veil"
          aria-label="Close navigation"
          onClick={() => toggle(false)}
        />
      )}
      <aside aria-label="Portal navigation">
        <div className="ijc-brand">
          <Link href="/">
            IJ <span>Idanre Jubilant Club</span>
          </Link>
          <button
            className="desk"
            aria-label={small ? "Expand navigation" : "Collapse navigation"}
            onClick={() => {
              localStorage.setItem("ijc-nav", small ? "full" : "small");
              collapse(!small);
            }}
          >
            {small ? <PanelLeftOpen /> : <PanelLeftClose />}
          </button>
          <button
            className="mobile"
            aria-label="Close menu"
            onClick={() => toggle(false)}
          >
            <X />
          </button>
        </div>
        <nav
          aria-label="Portal"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a")) toggle(false);
          }}
        >
          <Link href={home} aria-current={path === home ? "page" : undefined}>
            <House size={18} />
            Dashboard
          </Link>
          <Link href="/dashboard/ask" className="spark">
            <Sparkles size={18} />
            Ask Jubilant
          </Link>
          {Object.entries(groups).map(([title, links]) => (
            <details
              key={title + path}
              open={
                links.some(([, href]) => href === path) ||
                title === "Club finances"
              }
            >
              <summary>
                {title}
                {title === "Elections & voting" && active > 0 && (
                  <b>{active} live</b>
                )}
                <ChevronDown size={15} />
              </summary>
              {links.map(([label, href]) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={path === href ? "page" : undefined}
                >
                  {label}
                </Link>
              ))}
            </details>
          ))}
          <SignOutButton />
        </nav>
      </aside>
      <nav aria-label="Mobile shortcuts" className="ijc-dock">
        {shortcuts.map(([label, href, Icon]) => (
          <Link
            key={label}
            href={href}
            aria-current={path === href ? "page" : undefined}
          >
            <Icon size={20} />
            {label}
          </Link>
        ))}
        <button aria-expanded={open} onClick={() => toggle(!open)}>
          <Menu size={20} />
          More
        </button>
      </nav>
      {!admin && (
        <Link
          className="ijc-bell"
          href="/dashboard/notifications"
          aria-label={unread + " unread notifications"}
        >
          <Bell size={17} />
          {unread || ""}
        </Link>
      )}
      {path !== "/dashboard/ask" && (
        <Link
          className="ijc-ask"
          aria-label="Ask Jubilant"
          href="/dashboard/ask"
        >
          <Sparkles size={19} />
        </Link>
      )}
    </div>
  );
}
