import type { ReactNode } from "react";

/** Centred column used by every sign-in, sign-up and password screen. */
export function AuthCard({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <h1 className="text-center text-title">{title}</h1>
        {subtitle && <p className="mt-2 text-center text-body text-text-secondary">{subtitle}</p>}
        <div className="mt-8">{children}</div>
      </div>
    </main>
  );
}

export const authInputClass =
  "mt-1 h-10 max-md:h-touch w-full rounded-md border border-border-strong bg-bg px-3 text-body focus:border-primary focus:outline-none aria-invalid:border-error";

/** "or" line between the email form and Google. */
export function AuthDivider() {
  return (
    <div className="my-6 flex items-center gap-3 text-secondary text-text-secondary" role="separator">
      <span className="h-px flex-1 bg-border" />
      or
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

export function AuthError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-secondary text-error">
      {message}
    </p>
  );
}
