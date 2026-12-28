"use client";

import { useEffect, useState, useId } from "react";
import { createClient } from "@/lib/supabase/client";

export function useUnreadNotificationCount(userId?: string, initialCount = 0, scope = "navigation"): number {
  const [unreadCount, setUnreadCount] = useState(initialCount);
  const instance=useId();

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setInterval> | null = null;
    let target: string | undefined;
    const sync=()=>{if(target&&active)void refreshUnreadCount(target);};
    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null = null;
    const supabase = createClient();

    async function refreshUnreadCount(targetUserId: string) {
      const { count, error } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", targetUserId)
        .is("read_at", null);

      if (error) {
        console.error("Unable to load unread notification count.", error);
        return;
      }

      if (active) setUnreadCount(count ?? 0);
    }

    async function subscribe() {
      let targetUserId = userId;
      if (!targetUserId) {
        const { data: { user }, error } = await supabase.auth.getUser();
        if (error) {
          if (error.name !== "AuthSessionMissingError") {
            console.error("Unable to verify member notification access.", error);
          }
          return;
        }
        targetUserId = user?.id;
      }

      if (!targetUserId || !active) return;
      target=targetUserId;
      timer=setInterval(sync,30000);
      window.addEventListener("ijc-notifications-updated",sync);
      channel = supabase
        .channel(`member-notifications-${targetUserId}-${scope}-${instance}`)
        .on("postgres_changes", {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${targetUserId}`
        }, () => {
          void refreshUnreadCount(targetUserId);
        })
        .subscribe((status) => {
          if (status === "CHANNEL_ERROR") console.error("Live member notifications are unavailable.");
        });
      await refreshUnreadCount(targetUserId);
    }

    setUnreadCount(initialCount);
    void subscribe();

    return () => {
      active = false;
      if(timer)clearInterval(timer);
      window.removeEventListener("ijc-notifications-updated",sync);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [userId, initialCount, scope, instance]);

  return unreadCount;
}
