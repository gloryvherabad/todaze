"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { AuthError, authInputClass } from "@/components/auth/AuthCard";
import { ACCOUNT_KEY } from "@/lib/new-account";
import { isValidEmail, passwordProblem, signUpFailure, MIN_PASSWORD_LENGTH } from "@/lib/auth-rules";
import { createClient } from "@/lib/supabase/client";

type Sent = { email: string };

export function SignupForm({ next }: { next?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const [resent, setResent] = useState(false);

  const destination = next ?? "/today";

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const address = email.trim();
    if (!isValidEmail(address)) return setError("Enter a valid email address.");
    const problem = passwordProblem(password);
    if (problem) return setError(problem);

    setBusy(true);
    const supabase = createClient();
    const { data, error } = await supabase.auth.signUp({
      email: address,
      password,
      options: {
        // Email sign-up is a deliberate choice, so the account is "created" straight away: no welcome question.
        data: { [ACCOUNT_KEY]: "created" },
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(destination)}`,
      },
    });
    if (error) {
      setBusy(false);
      setError(signUpFailure(error));
      return;
    }
    // No session means the email must be confirmed first.
    if (!data.session) {
      setBusy(false);
      setSent({ email: address });
      return;
    }
    window.location.href = destination;
  };

  const resend = async () => {
    if (!sent) return;
    const { error } = await createClient().auth.resend({
      type: "signup",
      email: sent.email,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(destination)}` },
    });
    if (error) setError(signUpFailure(error));
    else setResent(true);
  };

  if (sent) {
    return (
      <div className="space-y-4 text-center">
        <p className="text-body">
          We sent a link to <span className="font-medium break-words">{sent.email}</span>. Open it to finish creating your account.
        </p>
        <AuthError message={error} />
        {resent ? (
          <p className="text-secondary text-text-secondary">A new link is on its way.</p>
        ) : (
          <Button variant="secondary" className="h-touch w-full" onClick={resend}>
            Resend email
          </Button>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div>
        <label htmlFor="signup-email" className="text-secondary font-medium">Email</label>
        <input
          id="signup-email"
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
        <label htmlFor="signup-password" className="text-secondary font-medium">Password</label>
        <input
          id="signup-password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby="signup-password-hint"
          className={authInputClass}
        />
        <p id="signup-password-hint" className="mt-1 text-secondary text-text-secondary">
          At least {MIN_PASSWORD_LENGTH} characters.
        </p>
      </div>
      <AuthError message={error} />
      <Button type="submit" variant="primary" className="h-touch w-full" loading={busy}>
        Create account
      </Button>
    </form>
  );
}
