"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, BookOpen, CalendarDays, CircleDollarSign, LayoutDashboard, Megaphone, Settings, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const items = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/members", label: "Members", icon: Users },
  { href: "/events", label: "Events", icon: CalendarDays },
  { href: "/updates", label: "Updates", icon: Megaphone },
  { href: "/resources", label: "Resources", icon: BookOpen },
  { href: "/dashboard/notifications", label: "Notifications", icon: Bell },
  { href: "/dashboard/ledger", label: "Financial ledger", icon: CircleDollarSign },
  { href: "/dashboard/settings", label: "Profile settings", icon: Settings }
];

export default function MemberNavigation() {
  const pathname = usePathname();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let active = true;
    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null = null;
    const supabase = createClient();

    async function refreshUnreadCount(userId: string) {
      const { count, error } = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).is("read_at", null);
      if (error) {
        console.error("Unable to load unread notification count.", error);
        return;
      }
      if (active) setUnreadCount(count || 0);
    }

    async function subscribe() {
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error) {
        console.error("Unable to verify member notification access.", error);
        return;
      }
      if (!user || !active) return;
      await refreshUnreadCount(user.id);
      channel = supabase.channel(`member-notifications-${user.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` }, () => {
          void refreshUnreadCount(user.id);
        })
        .subscribe((status) => {
          if (status === "CHANNEL_ERROR") console.error("Live member notifications are unavailable.");
        });
    }
    void subscribe();

    return () => {
      active = false;
      if (channel) void supabase.removeChannel(channel);
    };
  }, []);

  return <nav aria-label="Member portal" className="border-b border-slate-200 bg-white">
    <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3 py-2 sm:px-5">
      {items.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || (href === "/members" && pathname.startsWith("/members/"));
        return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-3 py-2 text-center text-xs font-semibold leading-tight transition-colors sm:text-sm ${active ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-amber-50 hover:text-slate-950"}`}>
          <Icon size={17} aria-hidden="true" className="shrink-0"/>
          <span>{label}</span>
          {href === "/dashboard/notifications" && unreadCount > 0 && <span aria-label={`${unreadCount} unread`} className="rounded-full bg-amber-300 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">{unreadCount > 99 ? "99+" : unreadCount}</span>}
        </Link>;
      })}
    </div>
  </nav>;
}
