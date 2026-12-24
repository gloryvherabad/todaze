/** Shared rules and messages for the email and password screens. */

export const MIN_PASSWORD_LENGTH = 8;

export function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

/** The problem with a new password, or null when it's fine. */
export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  return null;
}

type AuthFailure = { name?: string; message?: string; status?: number };

const isRateLimited = (e: AuthFailure) => e.status === 429;
const isOffline = (e: AuthFailure) => e.name === "AuthRetryableFetchError";

const RATE_LIMITED = "Too many tries. Wait a minute, then try again.";
const OFFLINE = "Couldn't reach todaze. Check your connection and try again.";

export function logInFailure(e: AuthFailure) {
  if (isRateLimited(e)) return RATE_LIMITED;
  if (isOffline(e)) return OFFLINE;
  if (/email not confirmed/i.test(e.message ?? "")) return "Confirm your email first. Check your inbox for the link.";
  // Same message for a wrong email and a wrong password, so the form doesn't reveal which accounts exist.
  return "Email or password is incorrect.";
}

export function signUpFailure(e: AuthFailure) {
  if (isRateLimited(e)) return RATE_LIMITED;
  if (isOffline(e)) return OFFLINE;
  if (/already (been )?registered/i.test(e.message ?? "")) return "There's already a todaze account with this email. Log in instead.";
  return "We couldn't create your account. Please try again.";
}

export function resetFailure(e: AuthFailure) {
  if (isRateLimited(e)) return RATE_LIMITED;
  if (isOffline(e)) return OFFLINE;
  return "We couldn't send the email. Please try again.";
}

export function newPasswordFailure(e: AuthFailure) {
  if (isRateLimited(e)) return RATE_LIMITED;
  if (isOffline(e)) return OFFLINE;
  if (/session/i.test(e.message ?? "")) return "This link has expired. Request a new one.";
  return "We couldn't save your new password. Please try again.";
}
