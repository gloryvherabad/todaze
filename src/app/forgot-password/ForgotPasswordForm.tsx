"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { AuthError, authInputClass } from "@/components/auth/AuthCard";
import { isValidEmail, resetFailure } from "@/lib/auth-rules";
import { createClient } from "@/lib/supabase/client";

export function ForgotPasswordForm({ expired }: { expired: boolean }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const address = email.trim();
    if (!isValidEmail(address)) return setError("Enter a valid email address.");

    setBusy(true);
    const { error } = await createClient().auth.resetPasswordForEmail(address, {
      redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent("/reset-password")}`,
    });
    setBusy(false);
    if (error) {
      setError(resetFailure(error));
      return;
    }
    // Same answer whether or not the account exists, so the form doesn't reveal who has one.
    setSentTo(address);
  };

  if (sentTo) {
    return (
      <div className="space-y-4 text-center">
        <p className="text-body">
          If there&apos;s a todaze account for <span className="font-medium break-words">{sentTo}</span>, we&apos;ve sent a link to
          reset the password. The link expires in an hour.
        </p>
        <Link href="/login" className="inline-block text-text underline underline-offset-2">Back to log in</Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {expired && (
        <p role="alert" className="text-secondary text-error">
          That link has expired or was already used. Request a new one below.
        </p>
      )}
      <p className="text-body text-text-secondary">Enter the email for your account and we&apos;ll send a link to reset your password.</p>
      <div>
        <label htmlFor="forgot-email" className="text-secondary font-medium">Email</label>
        <input
          id="forgot-email"
          type="email"
          autoComplete="email"
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={error ? true : undefined}
          className={authInputClass}
        />
      </div>
      <AuthError message={error} />
      <Button type="submit" variant="primary" className="h-touch w-full" loading={busy}>
        Send reset link
      </Button>
      <p className="text-center text-secondary">
        <Link href="/login" className="text-text-secondary underline underline-offset-2 hover:text-text">Back to log in</Link>
      </p>
    </form>
  );
}
