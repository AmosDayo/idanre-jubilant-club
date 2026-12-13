"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, BookOpen, CalendarDays, ChevronDown, CircleDollarSign, LayoutDashboard, Megaphone, Settings, UserRound, Users } from "lucide-react";
import { useUnreadNotificationCount } from "@/hooks/useUnreadNotificationCount";

export default function MemberNavigation({ userId }: { userId: string }) {
  const pathname = usePathname();
  const unreadCount = useUnreadNotificationCount(userId);
  const profilePath = `/members/${userId}`;

  function isActive(href: string) {
    const path = href.split("#")[0];
    if (path === "/dashboard") return pathname === path;
    if (path === "/members") {
      return pathname === path || (pathname.startsWith(`${path}/`) && pathname !== profilePath);
    }
    return pathname === path || pathname.startsWith(`${path}/`);
  }

  const clubActive = ["/dashboard/office","/dashboard/finance", "/members", "/events", "/updates", "/resources"].some(isActive);
  const accountActive = [
    "/dashboard/notifications",
    `${profilePath}#member-overview`,
    "/dashboard/ledger",
    "/dashboard/settings"
  ].some(isActive);

  const linkClass = (active: boolean) =>
    `flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 ${
      active ? "bg-[#e8f1ec] font-semibold text-[#075e4b]" : "text-slate-700 hover:bg-amber-50"
    }`;

  return <nav aria-label="Member portal" className="relative z-30 border-b border-slate-200 bg-white">
    <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-2 sm:flex-row sm:flex-wrap sm:items-center sm:px-5">
      <Link href="/dashboard" aria-current={isActive("/dashboard") ? "page" : undefined} className={`flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 sm:w-auto ${isActive("/dashboard") ? "bg-[#e8f1ec] text-[#075e4b]" : "text-slate-700 hover:bg-amber-50"}`}>
        <LayoutDashboard size={17} aria-hidden="true"/>Overview
      </Link>

      <details className="group relative w-full sm:w-auto">
        <summary className={`flex min-h-11 w-full cursor-pointer list-none items-center gap-2 rounded-xl px-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 sm:w-auto ${clubActive ? "bg-[#e8f1ec] text-[#075e4b]" : "text-slate-700 hover:bg-amber-50"}`}>
          <Users size={17} aria-hidden="true"/>Club
          <ChevronDown size={15} aria-hidden="true" className="ml-auto transition-transform group-open:rotate-180 sm:ml-0"/>
        </summary>
        <div className="mt-1 grid w-full gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-lg sm:absolute sm:left-0 sm:top-full sm:z-50 sm:mt-2 sm:w-64">
          <Link href="/members" aria-current={isActive("/members") ? "page" : undefined} className={linkClass(isActive("/members"))}><Users size={17} aria-hidden="true"/>Members</Link>
          <Link href="/dashboard/office" className={linkClass(isActive("/dashboard/office"))}><BookOpen size={17}/>Club office</Link><Link href="/dashboard/finance" className={linkClass(isActive("/dashboard/finance"))}><CircleDollarSign size={17}/>Club finances</Link>
          <Link href="/events" aria-current={isActive("/events") ? "page" : undefined} className={linkClass(isActive("/events"))}><CalendarDays size={17} aria-hidden="true"/>Events</Link>
          <Link href="/updates" aria-current={isActive("/updates") ? "page" : undefined} className={linkClass(isActive("/updates"))}><Megaphone size={17} aria-hidden="true"/>Updates</Link>
          <Link href="/resources" aria-current={isActive("/resources") ? "page" : undefined} className={linkClass(isActive("/resources"))}><BookOpen size={17} aria-hidden="true"/>Resources</Link>
        </div>
      </details>

      <details className="group relative w-full sm:w-auto">
        <summary className={`flex min-h-11 w-full cursor-pointer list-none items-center gap-2 rounded-xl px-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 sm:w-auto ${accountActive ? "bg-[#e8f1ec] text-[#075e4b]" : "text-slate-700 hover:bg-amber-50"}`}>
          <UserRound size={17} aria-hidden="true"/>My Account
          <ChevronDown size={15} aria-hidden="true" className="ml-auto transition-transform group-open:rotate-180 sm:ml-0"/>
        </summary>
        <div className="mt-1 grid w-full gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-lg sm:absolute sm:left-0 sm:top-full sm:z-50 sm:mt-2 sm:w-64">
          <Link href="/dashboard/notifications" aria-current={isActive("/dashboard/notifications") ? "page" : undefined} aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : undefined} className={linkClass(isActive("/dashboard/notifications"))}>
            <Bell size={17} aria-hidden="true"/>Notifications
            {unreadCount > 0 && <span aria-hidden="true" className="ml-auto rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-bold text-slate-950">{unreadCount > 99 ? "99+" : unreadCount}</span>}
          </Link>
          <Link href={`${profilePath}#member-overview`} aria-current={isActive(`${profilePath}#member-overview`) ? "page" : undefined} className={linkClass(isActive(`${profilePath}#member-overview`))}><UserRound size={17} aria-hidden="true"/>My Profile</Link>
          <Link href="/dashboard/ledger" aria-current={isActive("/dashboard/ledger") ? "page" : undefined} className={linkClass(isActive("/dashboard/ledger"))}><CircleDollarSign size={17} aria-hidden="true"/>Financial Ledger</Link>
          <Link href="/dashboard/settings" aria-current={isActive("/dashboard/settings") ? "page" : undefined} className={linkClass(isActive("/dashboard/settings"))}><Settings size={17} aria-hidden="true"/>Settings</Link>
        </div>
      </details>
    </div>
  </nav>;
}

