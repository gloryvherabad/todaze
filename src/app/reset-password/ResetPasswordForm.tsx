"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { AuthError, authInputClass } from "@/components/auth/AuthCard";
import { MIN_PASSWORD_LENGTH, newPasswordFailure, passwordProblem } from "@/lib/auth-rules";
import { createClient } from "@/lib/supabase/client";

export function ResetPasswordForm() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const problem = passwordProblem(password);
    if (problem) return setError(problem);
    if (password !== confirm) return setError("The two passwords don't match.");

    setBusy(true);
    const { error } = await createClient().auth.updateUser({ password });
    if (error) {
      setBusy(false);
      setError(newPasswordFailure(error));
      return;
    }
    window.location.href = "/today";
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div>
        <label htmlFor="reset-password" className="text-secondary font-medium">New password</label>
        <input
          id="reset-password"
          type="password"
          autoComplete="new-password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby="reset-password-hint"
          className={authInputClass}
        />
        <p id="reset-password-hint" className="mt-1 text-secondary text-text-secondary">
          At least {MIN_PASSWORD_LENGTH} characters.
        </p>
      </div>
      <div>
        <label htmlFor="reset-confirm" className="text-secondary font-medium">Confirm new password</label>
        <input
          id="reset-confirm"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          aria-invalid={error ? true : undefined}
          className={authInputClass}
        />
      </div>
      <AuthError message={error} />
      <Button type="submit" variant="primary" className="h-touch w-full" loading={busy}>
        Save new password
      </Button>
    </form>
  );
}
