import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/AuthCard";
import { createClient } from "@/lib/supabase/server";
import { ResetPasswordForm } from "./ResetPasswordForm";

export const metadata: Metadata = { title: "Choose a new password" };

/** Reached from the email link. The link's code has already been swapped for a session by /auth/callback. */
export default async function ResetPasswordPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();

  if (!data.user) {
    return (
      <AuthCard title="This link has expired">
        <p className="text-center text-body text-text-secondary">
          Reset links only work once and stop working after an hour.{" "}
          <Link href="/forgot-password" className="text-text underline underline-offset-2">Request a new link</Link>.
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Choose a new password">
      <ResetPasswordForm />
    </AuthCard>
  );
}
