"use client";

import { useSiteLanguage } from "@/components/SiteLanguage";
import { siteLabel } from "@/lib/site-language";
import Image from "next/image";
import Link from "next/link";
import ClubMark from "@/components/ClubMark";
import {InstallAppLink} from "@/components/InstallClubApp";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { publicNavDetails, publicNavGroups } from "@/components/public-nav-details";

type Props = {
  links: Array<{ label: string; href: string; current?: boolean }>;
  userId?: string;
  isAdmin?: boolean;
  name?: string | null;
  email?: string | null;
  avatarUrl?: string | null;
};

export default function MobileNavigation({
  links,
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
  const buttonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const displayName = name?.trim() || email?.split("@")[0] || "Member";

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.dataset.publicNavigationOpen = "true";
    // Isolate the modal from the rest of the page, including floating controls.
    const siblings = Array.from(document.body.children).filter((node):node is HTMLElement=>node instanceof HTMLElement && node!==drawerRef.current && !["SCRIPT","STYLE","LINK"].includes(node.tagName));
    const previouslyInert = siblings.map(node=>[node,node.inert] as const);
    for(const [node] of previouslyInert) node.inert=true;
    drawerRef.current?.querySelector<HTMLElement>("button, a[href]")?.focus();
    const desktop = window.matchMedia("(min-width: 1200px)");
    const onResize = () => { if(desktop.matches) setOpen(false); };
    desktop.addEventListener("change", onResize);
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        requestAnimationFrame(()=>buttonRef.current?.focus());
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
    return () => { document.removeEventListener("keydown", onKeyDown); desktop.removeEventListener("change", onResize); document.body.style.overflow = previousOverflow; delete document.body.dataset.publicNavigationOpen; for(const [node,inert] of previouslyInert) node.inert=inert; };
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
    requestAnimationFrame(()=>buttonRef.current?.focus());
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
      {open && createPortal(<div
        className="public-mobile-drawer fixed inset-0 overflow-y-auto overscroll-contain text-white"
        ref={drawerRef}
        id="mobile-primary-navigation"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mobile-navigation-title"
      >
        <div className="mx-auto flex min-h-full w-full max-w-xl flex-col px-5 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))]">
          <div className="flex items-center justify-between border-b border-white/15 pb-5">
            <div className="public-mobile-wordmark"><ClubMark size={44}/><div className="min-w-0">
              <p id="mobile-navigation-title" className="serif text-xl">
                Idanre Jubilant Club
              </p>
              <p className="mt-1 text-xs text-white/70">
                Unity · Progress · Service
              </p>
            </div></div>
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
            <Link className="public-mobile-dashboard" href={isAdmin?"/admin":"/dashboard"} onClick={()=>setOpen(false)}><LayoutDashboard size={19} aria-hidden="true"/>{local(isAdmin?"Admin workspace":"My dashboard")}<ArrowRight size={18} aria-hidden="true"/></Link>
          </div>}
          <nav aria-label={local("Public site navigation")} lang={language} className="public-mobile-links">
            {publicNavGroups.map(group=><div key={group.label} className="public-mobile-nav-group">
              <p>{local(group.label)}</p>
              {links.filter(item=>group.hrefs.includes(item.href)).map(({label,href,current})=>{const Icon=publicNavDetails(href).icon;return <Link key={href} href={href} aria-current={current?"page":undefined} onClick={()=>setOpen(false)} className="public-mobile-link"><Icon size={20} aria-hidden="true"/><span>{local(label)}</span><ChevronRight size={16} aria-hidden="true"/></Link>;})}
            </div>)}
            <InstallAppLink className="public-mobile-link public-install-drawer" onNavigate={()=>setOpen(false)}/>
          </nav>

          <section
            aria-label={userId ? "Your account" : "Member access"}
            className={userId?"public-mobile-signout-panel":"public-mobile-account-panel mt-auto rounded-2xl border border-white/15 bg-white/[.06] p-4"}
          >
            {userId ? (
              <>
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
                  className="public-mobile-signout"
                >
                  <LogOut size={18} aria-hidden="true" />
                  <span>{local(signingOut ? "Signing out…" : "Sign out")}</span><ArrowRight size={17} aria-hidden="true"/>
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
      </div>, document.body)}
    </>
  );
}
