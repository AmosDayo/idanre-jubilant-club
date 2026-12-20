"use client";

import SiteLanguageSelect, { SiteText } from "@/components/SiteLanguage";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import HomeAccountMenu from "@/components/HomeAccountMenu";
import MobileNavigation from "@/components/MobileNavigation";
import { useUnreadNotificationCount } from "@/hooks/useUnreadNotificationCount";

type Props = {
  links: Array<{ label: string; href: string }>;
  userId?: string;
  isAdmin?: boolean;
  name?: string | null;
  email?: string | null;
  avatarUrl?: string | null;
};

export default function ResponsiveAccountNavigation(props: Props) {
  const unreadCount = useUnreadNotificationCount(props.userId);

  return <>
    <div className="hidden items-center gap-2 xl:flex">
      <SiteLanguageSelect />
      <HomeAccountMenu {...props} unreadCount={unreadCount}/>
      {!props.userId && <Link className="btn !bg-[#d4b66e] !px-4 !py-3 !text-sm !text-[#142d37]" href="/signup"><SiteText>Apply for membership</SiteText><ArrowRight size={16}/></Link>}
    </div>
    <div className="xl:hidden">
      <MobileNavigation {...props} unreadCount={unreadCount}/>
    </div>
  </>;
}