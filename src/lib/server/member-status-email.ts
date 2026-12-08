type Decision = "approved" | "declined";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character] || character);
}

export async function sendMembershipDecisionEmail({
  email,
  name,
  decision,
  siteUrl
}: {
  email: string;
  name: string;
  decision: Decision;
  siteUrl: string;
}): Promise<"sent" | "not-configured" | "failed"> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) return "not-configured";

  const approved = decision === "approved";
  const title = approved ? "Your membership is approved" : "Membership application update";
  const message = approved
    ? "Your Idanre Jubilant Club membership has been approved. Sign in to explore the member portal, view club updates, and RSVP to events."
    : "Thank you for your interest in Idanre Jubilant Club. Your membership application was not approved. If you believe this is a mistake, contact the club administrator.";
  const safeName = escapeHtml(name || "Member");
  const safeTitle = escapeHtml(title);
  const safeMessage = escapeHtml(message);
  const loginUrl = `${siteUrl.replace(/\/+$/, "")}/login`;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: email,
        subject: title,
        html: `<main style="font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;line-height:1.6;color:#102b3f"><h1>${safeTitle}</h1><p>Hello ${safeName},</p><p>${safeMessage}</p>${approved ? `<p><a href="${loginUrl}">Sign in to the member portal</a></p>` : ""}</main>`,
        text: `Hello ${name || "Member"},\n\n${message}${approved ? `\n\nSign in to the member portal: ${loginUrl}` : ""}`
      })
    });
    if (!response.ok) {
      console.error("Email provider rejected a membership decision email.", { status: response.status });
      return "failed";
    }
    return "sent";
  } catch (failure) {
    console.error("Unable to deliver a membership decision email.", failure);
    return "failed";
  }
}
