"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
export default function PortalSession() {
  const path = usePathname();
  const [warning, set] = useState(false);
  const stay=useRef<()=>void>(()=>{});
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
          .finally(() => location.replace("/login?expired=1"));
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
    stay.current=touch;
    const t = setInterval(check, 5000);
    const events = ["keydown", "pointerdown", "wheel", "touchstart"];
    events.forEach((e) => window.addEventListener(e, touch));
    window.addEventListener("focus", check);
    return () => {
      stay.current=()=>{};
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
          <button onClick={()=>stay.current()} className="underline">
            Stay signed in
          </button>
        </div>
      )}
    </>
  );
}
