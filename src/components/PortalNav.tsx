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
  CalendarDays,
  Vote,
  HeartHandshake,
  FolderOpen,
  Settings,
  UserRound,
  ChartColumn,
  BookOpen,
  Receipt,
  ChartPie,
  Landmark,
  FileText,
  ScrollText,
  MessagesSquare,
  ClipboardList,
  Briefcase,
  UserCog,
  ShieldCheck,
  Image as Photo,
  Inbox,
  SlidersHorizontal,
  History,
  FilePenLine,
  Contact,
  PartyPopper,
  HandCoins,
  Newspaper,
  UsersRound,
  ClipboardCheck,
  type LucideIcon,
  Bell,
  ChevronDown,
  X,
} from "lucide-react";
import { useUnreadNotificationCount } from "@/hooks/useUnreadNotificationCount";
import SignOutButton from "./SignOutButton";

const office = "/dashboard/office",
  finance = "/dashboard/finance";
const icons: Record<string, LucideIcon> = {
  Finances: Wallet,
  Membership: Users,
  Activities: CalendarDays,
  Elections: Vote,
  Welfare: HeartHandshake,
  Documents: FolderOpen,
  Administration: Settings,
  "My account": UserRound,
  Overview: ChartColumn,
  Statements: BookOpen,
  Transactions: Receipt,
  Investments: Landmark,
  Reports: ChartPie,
  Directory: Contact,
  Accountability: ClipboardList,
  Celebrations: PartyPopper,
  Meetings: MessagesSquare,
  Events: CalendarDays,
  Announcements: Newspaper,
  Projects: Briefcase,
  "Vote & nominate": Vote,
  Polls: ClipboardCheck,
  Results: History,
  "Welfare fund": HandCoins,
  "Requests & history": HeartHandshake,
  "Document library": FolderOpen,
  Constitution: ScrollText,
  Applications: Inbox,
  "Manage members": UserCog,
  "Roles & permissions": ShieldCheck,
  "Manage events": CalendarDays,
  Communications: MessagesSquare,
  "Manage documents": FileText,
  "Secretary access": Wallet,
  "Audit trail": History,
  "Club details": SlidersHorizontal,
  "Content management": FilePenLine,
  Media: Photo,
  "Post entries": Receipt,
  Billing: HandCoins,
  "Expense approvals": ClipboardCheck,
  Profile: UserRound,
  Settings: Settings,
  "Club office": Briefcase,
  Notifications: Bell,
  Leadership: UsersRound,
};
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
  const [expanded, expand] = useState<string[]>([]);
  // Only menu labels are remembered. The current role still determines the links.
  const storageKey = "ijc-sidebar-sections";
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "[]");
      if (Array.isArray(saved))
        expand(saved.filter((item) => typeof item === "string"));
    } catch {
      // Restricted storage still allows toggling within the current page.
    }
  }, []);
  function toggleSection(title: string, reveal: boolean) {
    const next = reveal
      ? Array.from(new Set([...expanded, title]))
      : expanded.filter((item) => item !== title);
    expand(next);
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // The in-memory selection remains usable.
    }
  }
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
    let roleRequest = 0;
    async function refreshRole() {
      const version = ++roleRequest;
      const { data, error } = await db.rpc("portal_role");
      if (alive && version === roleRequest) assign(error ? "" : data || "");
    }
    void refreshRole();
    const roleTimer = setInterval(refreshRole, 30000);
    window.addEventListener("focus", refreshRole);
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
      if (alive) {
        identify(data?.full_name || "Account");
        photo(url || "");
      }
    })();
    return () => {
      alive = false;
      clearInterval(roleTimer);
      window.removeEventListener("focus", refreshRole);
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
    Finances: [
      ["Overview", finance],
      ["Statements", finance + "/members"],
      ["Transactions", finance + "/transactions"],
      ["Investments", finance + "/investments"],
      ["Reports", finance + "/reports"],
    ],
    Membership: [
      ["Directory", "/members"],
      ["Accountability", "/dashboard/accountability"],
      ["Celebrations", "/dashboard/community"],
    ],
    Activities: [
      ["Meetings", office + "/meetings"],
      ["Events", "/events"],
      ["Announcements", "/updates"],
      ["Projects", office + "/projects"],
    ],
    Elections: [
      ["Vote & nominate", election],
      ["Polls", office + "/polls"],
      ["Results", election + "?view=history"],
    ],
    Welfare: [
      ["Welfare fund", finance + "/welfare"],
      ["Requests & history", office + "/welfare"],
    ],
    Documents: [
      ["Document library", "/resources"],
      ["Constitution", "/resources?q=constitution"],
    ],
    ...(admin ||
    ["Financial Secretary", "Treasurer", "President", "Auditor"].includes(role)
      ? {
          Administration: [
            ...(admin
              ? [
                  ["Applications", "/admin/applications"],
                  ["AI Knowledge Centre", "/admin/knowledge"],
                  ["Manage members", "/admin/members"],
                  ["Roles & permissions", office + "/roles"],
                  ["Manage events", "/admin/events"],
                  ["Communications", "/admin/announcements"],
                  ["Manage documents", "/admin/resources"],

                  ["Secretary access", finance + "/manage"],
                  ["Audit trail", "/admin/audit-log"],
                  ["Club details", office + "/website"],
                  ["Content management", "/admin/content"],
                  ["Media", "/admin/media"],
                ]
              : []),
            ...(role === "Financial Secretary"
              ? [
                  ["Post entries", finance + "/manage"],
                  ["Billing", office + "/billing"],
                ]
              : []),
            ...(role === "Auditor" ? [["Audit trail", office + "/audit"]] : []),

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
          ["Club office", office],
          ["Notifications", "/dashboard/notifications"],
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

    ["Members", "/members", Users],
    ["Activities", "/events", CalendarDays],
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
        if (e.key === "Escape") {
          toggle(false);
        }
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
          onClick={() => {
            toggle(false);
          }}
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
            onClick={() => {
              toggle(false);
            }}
          >
            <X />
          </button>
        </div>
        <nav
          aria-label="Portal"
          className="rail"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a")) {
              toggle(false);
            }
          }}
        >
          <Link
            title="Dashboard"
            aria-label="Dashboard"
            href={home}
            aria-current={path === home ? "page" : undefined}
          >
            <House size={18} />
            <span>Dashboard</span>
          </Link>
          {Object.entries(groups).map(([title, items]) => {
            const Icon = icons[title],
              shown = expanded.includes(title);
            return (
              <div key={title}>
                <button
                  type="button"
                  title={title}
                  aria-label={title}
                  aria-expanded={shown}
                  aria-controls={"rail-" + title.replace(" ", "-")}
                  onClick={() => {
                    const compact =
                      small && window.matchMedia("(min-width:1050px)").matches;
                    if (compact) {
                      collapse(false);
                      localStorage.setItem("ijc-nav", "full");
                    }
                    toggleSection(title, compact || !shown);
                  }}
                >
                  <Icon size={18} />
                  <span>{title}</span>
                  {title === "Elections" && active > 0 && <b>{active}</b>}
                  <ChevronDown size={15} />
                </button>
                <div
                  hidden={!shown}
                  className="branch"
                  id={"rail-" + title.replace(" ", "-")}
                >
                  {items.map(([label, href]) => {
                    const Sub = icons[label] || FileText;
                    return (
                      <Link
                        key={href}
                        href={href}
                        aria-current={path === href ? "page" : undefined}
                      >
                        <Sub size={15} />
                        {label}
                        {label === "Notifications" && unread > 0 && (
                          <b>{unread}</b>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>
        <div className="rail-exit" title="Sign out">
          <SignOutButton />
        </div>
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
        <button
          aria-expanded={open}
          onClick={() => {
            toggle(!open);
          }}
        >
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
    </div>
  );
}
