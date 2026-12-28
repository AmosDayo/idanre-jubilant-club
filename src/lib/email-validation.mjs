// Shared provider-neutral email validation for public and administrative auth flows.
// Trim pasted outer whitespace and normalise case as Supabase Auth does.
// Never silently remove internal whitespace or repair a mistyped address.
export function normalizeEmail(value) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (!email || email.length > 254 || /[\s\p{Cc}\p{Cf}]/u.test(email)) return null;
  const parts = email.split("@");
  if (parts.length !== 2) return null;
  const [local, domain] = parts;
  if (!local || local.length > 64 || !domain || domain.length > 253) return null;
  // Ordinary unquoted email addresses, including plus aliases and apostrophes.
  if (!/^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+$/i.test(local) ||
      local.startsWith(".") || local.endsWith(".") || local.includes("..")) return null;
  const labels = domain.split(".");
  if (labels.length < 2 || labels.some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))) return null;
  return email;
}

export const emailValidationMessage = "Enter a valid email address, for example name@yahoo.com. Check for extra spaces or typing errors.";
// Never reveal whether an account exists or expose raw backend error messages.
export function signupErrorMessage(code) {
  switch (code) {
    case "weak_password": return "Choose a stronger password and try again.";
    case "email_address_invalid": return emailValidationMessage;
    case "email_address_not_authorized": return "The email service could not send a confirmation to this address. Contact a club administrator; you do not need to switch to Gmail.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit": return "Too many requests were made recently. Please try again in a few minutes.";
    case "signup_disabled": return "Membership registration is temporarily unavailable. Contact a club administrator.";
    case "unexpected_failure": return "The registration service could not complete your request. Please try again later or contact a club administrator.";
    default: return "We couldn't process your request. Check the details and try again. If you already have an account, sign in or reset your password.";
  }
}
