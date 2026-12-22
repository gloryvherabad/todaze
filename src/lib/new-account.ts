import type { User } from "@supabase/supabase-js";

/**
 * Google sign-in makes an account for anyone who doesn't have one, so todaze asks
 * right after: "pending" until they choose to create it, then "created".
 * Accounts from before this question have neither, and are never asked.
 */
export const ACCOUNT_KEY = "todaze_account";

type AccountUser = Pick<User, "created_at" | "user_metadata">;

/** The account can take a moment to be made while Google sends the person back. */
const JUST_NOW_MS = 10 * 60_000;

/** True when this sign-in is what made the account. */
export function isNewAccount(user: AccountUser, now = Date.now()) {
  return user.user_metadata?.[ACCOUNT_KEY] === undefined && now - Date.parse(user.created_at) < JUST_NOW_MS;
}

/** True until the person says they want the account. */
export function isPendingAccount(user: AccountUser | null | undefined) {
  return user?.user_metadata?.[ACCOUNT_KEY] === "pending";
}
