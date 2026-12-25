"use client";

import { useSiteLanguage } from "@/components/SiteLanguage";
import { siteLabel } from "@/lib/site-language";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  ArrowRight,
  ChevronRight,
  CircleDollarSign,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  UserRound,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { publicNavDetails, publicNavGroups } from "@/components/public-nav-details";

type Props = {
  links: Array<{ label: string; href: string; current?: boolean }>;
  userId?: string;
  unreadCount: number;
  isAdmin?: boolean;
  name?: string | null;
  email?: string | null;
  avatarUrl?: string | null;
};

export default function MobileNavigation({
  links,
  userId,
  unreadCount,
  isAdmin = false,
  name,
  email,
  avatarUrl,
}: Props) {
  const language = useSiteLanguage();
  const local = (text: string) => siteLabel(text, language);
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");
  const buttonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const displayName = name?.trim() || email?.split("@")[0] || "Member";

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    drawerRef.current?.querySelector<HTMLElement>("button, a[href]")?.focus();
    const desktop = window.matchMedia("(min-width: 1024px)");
    const onResize = () => { if(desktop.matches) setOpen(false); };
    desktop.addEventListener("change", onResize);
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = drawerRef.current?.querySelectorAll<HTMLElement>(
        "a[href], button:not([disabled])",
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!drawerRef.current?.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("keydown", onKeyDown); desktop.removeEventListener("change", onResize); document.body.style.overflow = previousOverflow; };
  }, [open]);

  async function signOut() {
    setSigningOut(true);
    setError("");
    try {
      const supabase = createClient();
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
      setOpen(false);
      router.replace("/login");
      router.refresh();
    } catch (failure) {
      console.error("Unable to sign out from the mobile navigation.", failure);
      setError("Sign out failed. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }

  function closeDrawer() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls="mobile-primary-navigation"
        aria-label={local(open ? "Close site navigation" : "Open site navigation")}
        onClick={() => setOpen((current) => !current)}
        className="public-mobile-menu-trigger"
      >
        {open ? (
          <X size={18} aria-hidden="true" />
        ) : (
          <Menu size={18} aria-hidden="true" />
        )}
      </button>
      <div
        hidden={!open}
        className="public-mobile-drawer fixed inset-0 z-[60] overflow-y-auto overscroll-contain bg-slate-950 text-white"
        ref={drawerRef}
        id="mobile-primary-navigation"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mobile-navigation-title"
      >
        <div className="mx-auto flex min-h-full w-full max-w-xl flex-col px-5 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))]">
          <div className="flex items-center justify-between border-b border-white/15 pb-5">
            <div>
              <p id="mobile-navigation-title" className="serif text-xl">
                Idanre Jubilant Club
              </p>
              <p className="mt-1 text-xs text-white/70">
                Unity · Progress · Service
              </p>
            </div>
            <button
              type="button"
              onClick={closeDrawer}
              aria-label={local("Close site navigation")}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/25 text-white hover:bg-white/10"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>

          {userId&&<div className="public-mobile-welcome">
            <div className="public-mobile-welcome-person">
              <span className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-amber-400 font-semibold text-slate-950">{avatarUrl?<Image src={avatarUrl} alt="" fill sizes="48px" unoptimized className="object-cover"/>:displayName.split(/\s+/).filter(Boolean).slice(0,2).map(part=>part[0]).join("").toUpperCase()}</span>
              <div className="min-w-0"><p className="public-mobile-welcome-caption">{local("Welcome back")}</p><strong className="block truncate">{displayName}</strong><p className="public-mobile-welcome-caption">{local(isAdmin?"Admin workspace":"Member portal")}</p></div>
            </div>
            <Link className="public-mobile-dashboard" href={isAdmin?"/admin":"/dashboard"} onClick={()=>setOpen(false)}><LayoutDashboard size={19} aria-hidden="true"/>{local(isAdmin?"Admin workspace":"Dashboard")}<ArrowRight size={18} aria-hidden="true"/></Link>
          </div>}
          <nav aria-label={local("Public site navigation")} lang={language} className="public-mobile-links">
            {publicNavGroups.map(group=><div key={group.label} className="public-mobile-nav-group">
              <p>{local(group.label)}</p>
              {links.filter(item=>group.hrefs.includes(item.href)).map(({label,href,current})=>{const Icon=publicNavDetails(href).icon;return <Link key={href} href={href} aria-current={current?"page":undefined} onClick={()=>setOpen(false)} className="public-mobile-link"><Icon size={20} aria-hidden="true"/><span>{local(label)}</span><ChevronRight size={16} aria-hidden="true"/></Link>;})}
            </div>)}
          </nav>

          <section
            aria-label={userId ? "Your account" : "Member access"}
            className="public-mobile-account-panel mt-auto rounded-2xl border border-white/15 bg-white/[.06] p-4"
          >
            {userId ? (
              <>
                <nav
                  aria-label={
                    isAdmin
                      ? "Administrator account navigation"
                      : "Member account navigation"
                  }
                  className="grid gap-1"
                >
                  <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-white/70">
                    {local(isAdmin ? "Workspace" : "Club")}
                  </p>
                  <Link
                    href={isAdmin ? "/admin" : "/dashboard"}
                    onClick={() => setOpen(false)}
                    className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm hover:bg-white/10"
                  >
                    <LayoutDashboard size={18} aria-hidden="true" />
                    {local(isAdmin ? "Admin overview" : "Dashboard")}
                  </Link>
                  <Link
                    href={`/members/${userId}#member-overview`}
                    onClick={() => setOpen(false)}
                    className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm hover:bg-white/10"
                  >
                    <UserRound size={18} aria-hidden="true" />
                    {local("My profile")}
                  </Link>
                  <Link
                    href={isAdmin ? "/dashboard/finance" : "/dashboard/ledger"}
                    onClick={() => setOpen(false)}
                    className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm hover:bg-white/10"
                  >
                    <CircleDollarSign size={18} aria-hidden="true" />
                    {local(isAdmin ? "Club finances" : "My finances")}
                  </Link>
                  <div className="my-2 border-t border-white/10" />
                  <p className="px-3 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wide text-white/70">
                    {local("My Account")}
                  </p>
                  <Link
                    href="/dashboard/notifications"
                    onClick={() => setOpen(false)}
                    aria-label={
                      unreadCount > 0
                        ? `Notifications, ${unreadCount} unread`
                        : undefined
                    }
                    className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm hover:bg-white/10"
                  >
                    <Bell size={18} aria-hidden="true" />
                    {local("Notifications")}
                    {unreadCount > 0 && (
                      <span
                        aria-hidden="true"
                        className="ml-auto rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-bold text-slate-950"
                      >
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    )}
                  </Link>
                  <Link
                    href="/dashboard/settings"
                    onClick={() => setOpen(false)}
                    className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm hover:bg-white/10"
                  >
                    <Settings size={18} aria-hidden="true" />
                    {local("Settings")}
                  </Link>
                </nav>
                {error && (
                  <p
                    role="alert"
                    className="mt-2 rounded-lg bg-red-950 px-3 py-2 text-sm text-red-100"
                  >
                    {local(error)}
                  </p>
                )}
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={() => void signOut()}
                  className="mt-3 flex min-h-11 w-full items-center gap-3 rounded-xl border-t border-white/10 px-3 pt-3 text-left text-sm text-red-200 hover:bg-red-950/40 disabled:opacity-60"
                >
                  <LogOut size={18} aria-hidden="true" />
                  {local(signingOut ? "Signing out…" : "Sign out")}
                </button>
              </>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
                  className="btn min-h-11 border border-white/30 !text-white hover:!bg-white/10"
                >
                  {local("Member sign in")}
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setOpen(false)}
                  className="btn min-h-11 !bg-amber-400 !text-slate-950 hover:!bg-amber-300"
                >
                  {local("Apply for membership")}
                </Link>
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
