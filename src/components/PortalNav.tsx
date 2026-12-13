"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  House,
  Wallet,
  CalendarDays,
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
  const groups: Record<string, string[][]> = {
    Finances: [
      ["Club finances", finance],
      ...(!admin ? [["My finances", "/dashboard/ledger"]] : []),
      ["Investments", finance + "/investments"],
      ["Outstanding", finance + "/outstanding"],
      ["Reports", finance + "/reports"],
    ],
    Community: [
      ["Member directory", "/members"],
      ["Welfare", office + "/welfare"],
      ["Projects", office + "/projects"],
    ],
    Activities: [
      ["Meetings & minutes", office + "/meetings"],
      ["Events", "/events"],
      ["Secret ballots", "/dashboard/elections"],
      ["Advisory polls", office + "/polls"],
    ],
    Resources: [
      ["Documents", "/resources"],
      ["Constitution", "/resources?q=constitution"],
      ["Announcements", "/updates"],
    ],
    Management: [
      ["Club office", office],
      ...(admin
        ? [
            ["Applications", "/admin/applications"],
            ["Manage members", "/admin/members"],
            ["Roles & permissions", office + "/roles"],
            ["Manage events", "/admin/events"],
            ["Communications", "/admin/announcements"],
            ["Manage documents", "/admin/resources"],
            ["Audit log", "/admin/audit-log"],
          ]
        : [["Payment disputes", office + "/disputes"]]),
    ],
    ...(admin
      ? {
          Website: [
            ["Club details", office + "/website"],
            ["Website editor", "/admin/content"],
            ["Media", "/admin/media"],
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
  const shortcuts = [
    ["Home", home, House],
    ["Finances", finance, Wallet],
    ["Activities", office + "/meetings", CalendarDays],
    ["Community", "/members", Users],
  ] as const;
  return (
    <div
      className={
        "ijc-nav " + (small ? "compact " : "") + (open ? "expanded" : "")
      }
      onKeyDown={(e) => {
        if (e.key === "Escape") toggle(false);
      }}
    >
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
                title === "Finances" ||
                title === "Management"
              }
            >
              <summary>
                {title}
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
