"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleDollarSign, LayoutDashboard, Settings, Users } from "lucide-react";

const items = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/members", label: "Members", icon: Users },
  { href: "/dashboard/ledger", label: "Financial ledger", icon: CircleDollarSign },
  { href: "/dashboard/settings", label: "Profile settings", icon: Settings }
];

export default function MemberNavigation() {
  const pathname = usePathname();

  return <nav aria-label="Member portal" className="border-b border-slate-200 bg-white">
    <div className="mx-auto grid max-w-7xl grid-cols-4 gap-1 px-3 py-2 sm:px-5">
      {items.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || (href === "/members" && pathname.startsWith("/members/"));
        return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-xl px-1.5 py-2 text-center text-[11px] font-semibold leading-tight transition-colors sm:px-2 sm:text-sm ${active ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-amber-50 hover:text-slate-950"}`}>
          <Icon size={17} aria-hidden="true" className="hidden shrink-0 sm:block"/>
          <span>{label}</span>
        </Link>;
      })}
    </div>
  </nav>;
}
