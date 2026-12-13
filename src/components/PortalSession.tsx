"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
export default function PortalSession() {
  const path = usePathname();
  const [warning, set] = useState(false);
  const portal = /^\/(dashboard|members|admin|resources|updates)(\/|$)/.test(
    path,
  );
  useEffect(() => {
    if (!portal) return;
    let last = Date.now(),
      ending = false;
    const bus =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel("club-session")
        : null;
    if (bus)
      bus.onmessage = () => {
        last = Date.now();
        set(false);
      };
    function check() {
      const age = Date.now() - last;
      set(age > 29 * 60000);
      if (age >= 30 * 60000 && !ending) {
        ending = true;
        void createClient()
          .auth.signOut({ scope: "local" })
          .finally(() => location.replace("/login"));
      }
    }
    function touch() {
      check();
      if (!ending) {
        bus?.postMessage("active");
        last = Date.now();
        set(false);
      }
    }
    const t = setInterval(check, 5000);
    const events = ["keydown", "pointerdown", "wheel", "touchstart"];
    events.forEach((e) => window.addEventListener(e, touch));
    window.addEventListener("focus", check);
    return () => {
      bus?.close();
      clearInterval(t);
      events.forEach((e) => window.removeEventListener(e, touch));
      window.removeEventListener("focus", check);
    };
  }, [portal]);
  if (!portal) return null;
  return (
    <>
      {warning && (
        <div
          role="alert"
          className="fixed inset-x-0 top-0 z-50 bg-amber-100 p-4 text-center text-slate-950"
        >
          Signing out after 30 minutes of inactivity.{" "}
          <button onClick={() => set(false)} className="underline">
            Stay signed in
          </button>
        </div>
      )}
      {path.startsWith("/dashboard") && (
        <>
          <div className="h-20 sm:hidden print:hidden" />
          <nav
            aria-label="Mobile shortcuts"
            className="receipt-hide fixed inset-x-0 bottom-0 z-40 flex justify-around border-t bg-white py-4 text-sm font-semibold text-[#102b3f] sm:hidden print:hidden"
          >
            {[
              ["Home", "/dashboard"],
              ["Finance", "/dashboard/finance"],
              ["Office", "/dashboard/office"],
              ["Profile", "/dashboard/settings"],
            ].map(([label, url]) => (
              <Link
                key={url}
                className={path === url ? "underline underline-offset-4" : ""}
                href={url}
              >
                {label}
              </Link>
            ))}
          </nav>
        </>
      )}
    </>
  );
}
