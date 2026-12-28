"use client";
import Link from "next/link";
import {Bell,ArrowRight} from "lucide-react";
import {useUnreadNotificationCount} from "@/hooks/useUnreadNotificationCount";
export default function DashboardUnreadMetric({userId,initial}:{userId:string;initial:number|null}){
 const unread=useUnreadNotificationCount(userId,initial??-1,"dashboard");
 return <Link href="/dashboard/notifications" className="md-stat md-stat-link" data-tone={unread>0?"accent":"neutral"}><span className="md-icon"><Bell size={21} aria-hidden="true"/></span><span className="md-stat-label">Unread notifications</span><strong aria-live="polite">{unread<0?"—":unread.toLocaleString("en-NG")}</strong><span className="md-stat-foot">{unread<0?"Count unavailable":"Open notifications"}<ArrowRight size={15}/></span></Link>;
}
