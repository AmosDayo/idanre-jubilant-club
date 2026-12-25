"use client";

import { useSiteLanguage } from "@/components/SiteLanguage";
import { siteLabel } from "@/lib/site-language";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  ChevronDown,
  CircleDollarSign,
  LayoutDashboard,
  LogOut,
  Settings,
  UserRound,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Props = {
  userId?: string;
  unreadCount: number;
  isAdmin?: boolean;
  name?: string | null;
  email?: string | null;
  avatarUrl?: string | null;
};

export default function HomeAccountMenu({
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
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const signedIn = Boolean(userId);
  const displayName = name?.trim() || email?.split("@")[0] || "Member";
  const initials = displayName.split(/\s+/).filter(Boolean).slice(0,2).map(part=>part[0]).join("").toUpperCase();

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !menuRef.current?.contains(event.target)
      )
        setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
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
      console.error(
        "Unable to sign out from the homepage account menu.",
        failure,
      );
      setError("Sign out failed. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }

  if (!signedIn || !userId) {
    return (
      <Link
        className="public-signin"
        href="/login"
      >
        <UserRound size={18} aria-hidden="true"/>{local("Member sign in")}
      </Link>
    );
  }

  return (
    <div className="relative" ref={menuRef}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Account options for ${displayName}`}
        aria-expanded={open}
        aria-controls="homepage-account-menu"
        onClick={() => setOpen((current) => !current)}
        className="public-account-trigger"
      >
        <span className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-amber-400 font-semibold text-slate-950">
          {avatarUrl ? (
            <Image
              src={avatarUrl}
              alt=""
              fill
              sizes="36px"
              unoptimized
              className="object-cover"
            />
          ) : (
            <span aria-hidden>{initials}</span>
          )}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-xs font-semibold sm:text-sm">
            {displayName}
          </span>
          <span className="hidden text-[10px] text-white/85 sm:block">
            {local(isAdmin ? "Admin workspace" : "Member portal")}
          </span>
        </span>
        <ChevronDown
          size={15}
          aria-hidden="true"
          className={`shrink-0 text-amber-300 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      <div
        id="homepage-account-menu"
        hidden={!open}
        className="public-account-menu"
      >
        <div className="public-account-menu-heading">
          <span className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-amber-400 font-semibold text-slate-950">{avatarUrl?<Image src={avatarUrl} alt="" fill sizes="48px" unoptimized className="object-cover"/>:initials}</span>
          <div className="min-w-0"><p className="truncate text-sm font-semibold">{displayName}</p>
          <p className="public-account-role">{local(isAdmin ? "Admin workspace" : "Member portal")}</p>
          {email && (
            <p className="mt-0.5 truncate text-xs text-slate-500">{email}</p>
          )}
          </div>
        </div>
        <nav aria-label="Account options" className="py-1">
          <p className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            {local(isAdmin ? "Workspace" : "Club")}
          </p>
          <div>
            <Link
              href={isAdmin ? "/admin" : "/dashboard"}
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-slate-50"
            >
              <LayoutDashboard
                size={17}
                aria-hidden="true"
                className="text-slate-500"
              />
              {local(isAdmin ? "Admin overview" : "Dashboard")}
            </Link>
            <Link
              href={`/members/${userId}#member-overview`}
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-slate-50"
            >
              <UserRound
                size={17}
                aria-hidden="true"
                className="text-slate-500"
              />
              {local("My profile")}
            </Link>
            <Link
              href={isAdmin ? "/dashboard/finance" : "/dashboard/ledger"}
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-slate-50"
            >
              <CircleDollarSign
                size={17}
                aria-hidden="true"
                className="text-slate-500"
              />
              {local(isAdmin ? "Club finances" : "My finances")}
            </Link>
          </div>
          <div className="my-1 border-t border-slate-100" />
          <p className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            {local("My Account")}
          </p>
          <div>
            <Link
              href="/dashboard/notifications"
              onClick={() => setOpen(false)}
              aria-label={
                unreadCount > 0
                  ? `Notifications, ${unreadCount} unread`
                  : undefined
              }
              className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-slate-50"
            >
              <Bell size={17} aria-hidden="true" className="text-slate-500" />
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
              className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-slate-50"
            >
              <Settings
                size={17}
                aria-hidden="true"
                className="text-slate-500"
              />
              {local("Settings")}
            </Link>
          </div>
        </nav>
        {error && (
          <p
            role="alert"
            className="mx-3 my-1 rounded-lg bg-red-50 p-2 text-xs text-red-700"
          >
            {local(error)}
          </p>
        )}
        <div className="mt-1 border-t border-slate-100 pt-1">
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void signOut()}
            className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-red-700 hover:bg-red-50 disabled:opacity-60"
          >
            <LogOut size={17} aria-hidden="true" />
            {local(signingOut ? "Signing out…" : "Sign out")}
          </button>
        </div>
      </div>
    </div>
  );
}
