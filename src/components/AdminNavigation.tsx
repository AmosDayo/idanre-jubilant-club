"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/applications", label: "Applications" },
  { href: "/admin/members", label: "Members" },
  { href: "/members", label: "Member directory" },
  { href: "/admin/content", label: "Website content" },
  { href: "/admin/media", label: "Media" },
  { href: "/admin/events", label: "Events" },
  { href: "/admin/announcements", label: "Announcements" },
  { href: "/admin/resources", label: "Resources" },
  { href: "/admin/audit-log", label: "Audit log" },
  { href: "/admin/settings", label: "Settings" }
];

export default function AdminNavigation() {
  const pathname = usePathname();

  return <nav aria-label="Admin sections" className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/95 shadow-sm backdrop-blur">
    <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3 py-2.5">
      {links.map(({ href, label }) => {
        const active = pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`));
        return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`shrink-0 rounded-xl px-3 py-3 text-sm font-medium transition ${active ? "bg-amber-400 text-[#102b3f]" : "text-white hover:bg-white/10"}`}>
          {label}
        </Link>;
      })}
    </div>
  </nav>;
}
