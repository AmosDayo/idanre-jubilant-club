"use client";

import type { MouseEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, CalendarDays, ChevronDown, Image, LayoutDashboard, Megaphone, Settings, ShieldCheck, UserCheck, Users } from "lucide-react";

const sections = [
  {
    label: "People",
    icon: Users,
    links: [
      { href: "/admin/applications", label: "Review applications", icon: UserCheck },
      { href: "/admin/members", label: "Manage members", icon: Users },
      { href: "/members", label: "Browse member directory", icon: Users }
    ]
  },
  {
    label: "Club Operations",
    icon: CalendarDays,
    links: [
      {href:"/dashboard/office",label:"Club office",icon:ShieldCheck},{href:"/dashboard/finance",label:"Club finances",icon:BookOpen},{ href: "/admin/events", label: "Manage events", icon: CalendarDays },
      { href: "/events", label: "View published events", icon: CalendarDays },
      { href: "/admin/announcements", label: "Publish announcements", icon: Megaphone },
      { href: "/updates", label: "View member updates", icon: Megaphone },
      { href: "/admin/resources", label: "Manage resources", icon: BookOpen },
      { href: "/resources", label: "Browse member resources", icon: BookOpen }
    ]
  },
  {
    label: "Website",
    icon: Image,
    links: [
      { href: "/admin/content", label: "Website content", icon: Megaphone },
      { href: "/admin/media", label: "Media", icon: Image }
    ]
  },
  {
    label: "Governance",
    icon: ShieldCheck,
    links: [
      { href: "/admin/audit-log", label: "Audit log", icon: ShieldCheck },
      { href: "/admin/settings", label: "Settings", icon: Settings }
    ]
  }
];

export default function AdminNavigation() {
  const pathname = usePathname();

  function isActive(href: string) {
    return pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`));
  }

  function closeGroup(event: MouseEvent<HTMLAnchorElement>) {
    event.currentTarget.closest("details")?.removeAttribute("open");
  }

  return <nav aria-label="Admin sections" className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/95 shadow-sm backdrop-blur">
    <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:px-5">
      <Link href="/admin" aria-current={pathname === "/admin" ? "page" : undefined} className={`flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 sm:w-auto ${pathname === "/admin" ? "bg-amber-400 text-[#102b3f]" : "text-white hover:bg-white/10"}`}>
        <LayoutDashboard size={17} aria-hidden="true"/>Overview
      </Link>
      {sections.map(({ label, icon: Icon, links }) => {
        const active = links.some(({ href }) => isActive(href));
        return <details key={label} className="group relative w-full sm:w-auto">
          <summary className={`flex min-h-11 w-full cursor-pointer list-none items-center gap-2 rounded-xl px-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 sm:w-auto ${active ? "bg-amber-400 text-[#102b3f]" : "text-white hover:bg-white/10"}`}>
            <Icon size={17} aria-hidden="true"/>{label}
            <ChevronDown size={15} aria-hidden="true" className="ml-auto transition-transform group-open:rotate-180 sm:ml-0"/>
          </summary>
          <div className="mt-1 grid w-full gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-lg sm:absolute sm:left-0 sm:top-full sm:z-50 sm:mt-2 sm:w-64">
            <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
            {links.map(({ href, label: linkLabel, icon: LinkIcon }) => {
              const linkActive = isActive(href);
              return <Link key={href} href={href} onClick={closeGroup} aria-current={linkActive ? "page" : undefined} className={`flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 ${linkActive ? "bg-amber-50 font-semibold text-[#075e4b]" : "text-slate-700 hover:bg-slate-50"}`}>
                <LinkIcon size={17} aria-hidden="true" className="text-slate-500"/>{linkLabel}
              </Link>;
            })}
          </div>
        </details>;
      })}
    </div>
  </nav>;
}

