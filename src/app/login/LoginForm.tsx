"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { AuthError, authInputClass } from "@/components/auth/AuthCard";
import { isValidEmail, logInFailure } from "@/lib/auth-rules";
import { createClient } from "@/lib/supabase/client";

export function LoginForm({ next }: { next?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    if (!isValidEmail(email)) return setError("Enter a valid email address.");
    if (!password) return setError("Enter your password.");

    setBusy(true);
    const { error } = await createClient().auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setBusy(false);
      setError(logInFailure(error));
      return;
    }
    // Full load, so the server sees the new session cookies straight away.
    window.location.href = next ?? "/today";
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div>
        <label htmlFor="login-email" className="text-secondary font-medium">Email</label>
        <input
          id="login-email"
          type="email"
          autoComplete="email"
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={error ? true : undefined}
          className={authInputClass}
        />
      </div>
      <div>
        <div className="flex items-baseline justify-between">
          <label htmlFor="login-password" className="text-secondary font-medium">Password</label>
          <Link href="/forgot-password" className="text-secondary text-text-secondary underline underline-offset-2 hover:text-text">
            Forgot password?
          </Link>
        </div>
        <input
          id="login-password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={error ? true : undefined}
          className={authInputClass}
        />
      </div>
      <AuthError message={error} />
      <Button type="submit" variant="primary" className="h-touch w-full" loading={busy}>
        Log in
      </Button>
    </form>
  );
}
