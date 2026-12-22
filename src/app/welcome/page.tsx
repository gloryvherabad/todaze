import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isPendingAccount } from "@/lib/new-account";
import { isSafePath } from "@/lib/safe-path";
import { createClient } from "@/lib/supabase/server";
import { AccountChoice } from "./AccountChoice";

export const metadata: Metadata = { title: "Create an account" };

/** Shown once, when someone signs in with a Google account that isn't in todaze yet. */
export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const { error, next } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  if (!isPendingAccount(data.user)) redirect("/today");

  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-sm text-center">
        <h1 className="text-title">Create an account?</h1>
        <p className="mt-2 text-body text-text-secondary">
          There&apos;s no todaze account for{" "}
          <span className="font-medium break-words text-text">{data.user.email ?? "this Google account"}</span> yet.
        </p>
        <AccountChoice next={next && isSafePath(next) ? next : undefined} />
        {error && (
          <p role="alert" className="mt-4 text-secondary text-error">
            We couldn&apos;t create your account. Please try again.
          </p>
        )}
      </div>
    </main>
  );
}
