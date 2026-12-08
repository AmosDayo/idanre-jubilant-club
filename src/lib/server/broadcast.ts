import type { SupabaseClient } from "@supabase/supabase-js";

export type BroadcastKind = "event" | "event_update" | "event_reminder" | "event_cancelled" | "announcement";
type BroadcastContent = { title: string; body: string; href: string; emailSubject: string };
type BroadcastResult = {
  notified: number;
  emailSent: number;
  emailPending: number;
  emailStatus: "sent" | "not-configured" | "failed" | "not-needed";
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character] || character);
}

async function loadContent(client: SupabaseClient, kind: BroadcastKind, relatedId: string): Promise<BroadcastContent> {
  if (kind === "announcement") {
    const { data, error } = await client.from("announcements").select("title,body").eq("id", relatedId).single();
    if (error) throw error;
    return {
      title: data.title,
      body: data.body,
      href: "/updates",
      emailSubject: `Club update: ${data.title}`
    };
  }

  const { data, error } = await client.from("events").select("title,description,event_date,venue").eq("id", relatedId).single();
  if (error) throw error;
  const when = new Date(data.event_date).toLocaleString("en-NG", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Africa/Lagos"
  });
  const isCancelled = kind === "event_cancelled";
  const body = [
    isCancelled ? "This event has been cancelled." : null,
    data.description,
    `When: ${when}`,
    `Where: ${data.venue || "Venue to be announced"}`
  ].filter(Boolean).join("\n");
  return {
    title: kind === "event_reminder"
      ? `Coming up: ${data.title}`
      : kind === "event_update"
        ? `Event updated: ${data.title}`
        : isCancelled
          ? `Event cancelled: ${data.title}`
          : `New club event: ${data.title}`,
    body,
    href: "/events",
    emailSubject: kind === "event_reminder"
      ? `Reminder: ${data.title} is coming up`
      : kind === "event_update"
        ? `Event updated: ${data.title}`
        : isCancelled
          ? `Cancelled: ${data.title}`
          : `New club event: ${data.title}`
  };
}

export async function broadcastClubUpdate(client: SupabaseClient, kind: BroadcastKind, relatedId: string, force = false): Promise<BroadcastResult> {
  const content = await loadContent(client, kind, relatedId);
  if (force) {
    const { error: resetError } = await client.rpc("reset_club_notification", {
      p_type: kind,
      p_related_id: relatedId,
      p_title: content.title,
      p_body: content.body,
      p_href: content.href
    });
    if (resetError) throw resetError;
  }
  const { data: members, error: membersError } = await client
    .from("profiles")
    .select("id,email,email_notifications_enabled")
    .in("membership_status", ["Active", "Dues Paid"]);
  if (membersError) throw membersError;
  if (!members?.length) return { notified: 0, emailSent: 0, emailPending: 0, emailStatus: "not-needed" };

  const notificationRows = members.map((member) => ({
    user_id: member.id,
    type: kind,
    related_id: relatedId,
    title: content.title,
    body: content.body,
    href: content.href
  }));
  const { error: insertError } = await client.from("notifications").upsert(notificationRows, {
    onConflict: "user_id,type,related_id",
    ignoreDuplicates: true
  });
  if (insertError) throw insertError;

  const memberIds = members.map((member) => member.id);
  const { data: notifications, error: notificationsError } = await client
    .from("notifications")
    .select("id,user_id,email_sent_at")
    .eq("type", kind)
    .eq("related_id", relatedId)
    .in("user_id", memberIds);
  if (notificationsError) throw notificationsError;

  const membersById = new Map(members.map((member) => [member.id, member]));
  const emailTargets = (notifications || []).flatMap((notification) => {
    const member = membersById.get(notification.user_id);
    return member?.email_notifications_enabled && member.email && !notification.email_sent_at
      ? [{ notificationId: notification.id as string, email: member.email as string }]
      : [];
  });
  if (!emailTargets.length) {
    return { notified: members.length, emailSent: 0, emailPending: 0, emailStatus: "not-needed" };
  }

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) {
    return { notified: members.length, emailSent: 0, emailPending: emailTargets.length, emailStatus: "not-configured" };
  }

  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
  const html = `<main style="font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;line-height:1.6;color:#102b3f"><h1>${escapeHtml(content.title)}</h1><p>${escapeHtml(content.body).replace(/\n/g, "<br>")}</p><p><a href="${siteUrl}${content.href}">Open the member portal</a></p></main>`;
  const emailText = `${content.title}\n\n${content.body}\n\nOpen the member portal: ${siteUrl}${content.href}`;
  let emailSent = 0;
  let hasFailed = false;

  for (let offset = 0; offset < emailTargets.length; offset += 100) {
    const batch = emailTargets.slice(offset, offset + 100);
    try {
      const response = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          emails: batch.map(({ email }) => ({
            from,
            to: email,
            subject: content.emailSubject,
            html,
            text: emailText
          }))
        })
      });
      if (!response.ok) {
        console.error("Email provider rejected a club notification batch.", { status: response.status });
        hasFailed = true;
        continue;
      }

      const ids = batch.map(({ notificationId }) => notificationId);
      const { error: markError } = await client.rpc("mark_notifications_emailed", { p_notification_ids: ids });
      if (markError) {
        console.error("Email was accepted, but notification delivery status could not be saved.", markError);
        hasFailed = true;
        continue;
      }
      emailSent += batch.length;
    } catch (failure) {
      console.error("Unable to deliver a club notification email batch.", failure);
      hasFailed = true;
    }
  }

  return {
    notified: members.length,
    emailSent,
    emailPending: emailTargets.length - emailSent,
    emailStatus: hasFailed ? "failed" : "sent"
  };
}
