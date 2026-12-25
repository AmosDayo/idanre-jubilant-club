"use client";

import { useSiteLanguage } from "@/components/SiteLanguage";
import { siteLabel } from "@/lib/site-language";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  UserRound,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Props = {
  userId?: string;
  isAdmin?: boolean;
  name?: string | null;
  email?: string | null;
  avatarUrl?: string | null;
};

export default function HomeAccountMenu({
  userId,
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
        <span className="public-account-identity min-w-0">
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
        {error && (
          <p
            role="alert"
            className="mx-3 my-1 rounded-lg bg-red-50 p-2 text-xs text-red-700"
          >
            {local(error)}
          </p>
        )}
        <Link className="public-account-workspace" href={isAdmin ? "/admin" : "/dashboard"} onClick={() => setOpen(false)}>
          <LayoutDashboard size={19} aria-hidden="true"/>
          <span>{local(isAdmin ? "Admin workspace" : "My dashboard")}</span>
          <ArrowUpRight size={16} aria-hidden="true"/>
        </Link>
        <div className="public-account-signout-footer">
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void signOut()}
            className="public-account-signout"
          >
            <LogOut size={17} aria-hidden="true" />
            <span>{local(signingOut ? "Signing out…" : "Sign out")}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
