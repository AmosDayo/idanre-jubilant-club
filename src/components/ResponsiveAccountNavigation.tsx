"use client";
import Link from "next/link";
import { Bell } from "lucide-react";
import HomeAccountMenu from "@/components/HomeAccountMenu";
import MobileNavigation from "@/components/MobileNavigation";
import { useUnreadNotificationCount } from "@/hooks/useUnreadNotificationCount";

type Props = {
  links: Array<{ label: string; href: string; current?: boolean }>;
  userId?: string;
  isAdmin?: boolean;
  name?: string | null;
  email?: string | null;
  avatarUrl?: string | null;
};
export default function ResponsiveAccountNavigation(props: Props) {
  const unreadCount = useUnreadNotificationCount(props.userId);
  return <div className="public-account-actions">
    {props.userId && <Link href="/dashboard/notifications" className="public-notification-trigger" aria-label={unreadCount>0?`Notifications, ${unreadCount} unread`:"Notifications"}>
      <Bell size={21} aria-hidden="true"/>{unreadCount>0&&<span aria-hidden="true">{unreadCount>99?"99+":unreadCount}</span>}
    </Link>}
    <div className="public-desktop-account"><HomeAccountMenu {...props}/></div>
    <div className="public-mobile-account"><MobileNavigation {...props}/></div>
  </div>;
}
