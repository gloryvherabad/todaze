import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard, AuthDivider, AuthError } from "@/components/auth/AuthCard";
import { isSafePath } from "@/lib/safe-path";
import { LoginButton } from "./LoginButton";
import { LoginForm } from "./LoginForm";
import { NativeAuthListener } from "./NativeAuthListener";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const { error, next } = await searchParams;
  const safeNext = next && isSafePath(next) ? next : undefined;
  const signupHref = safeNext ? `/signup?next=${encodeURIComponent(safeNext)}` : "/signup";

  return (
    <>
      <NativeAuthListener />
      <AuthCard
        title="Log in to todaze"
        subtitle={
          <>
            Don&apos;t have an account?{" "}
            <Link href={signupHref} className="text-text underline underline-offset-2">Sign up</Link>
          </>
        }
      >
        <LoginForm next={safeNext} />
        <AuthDivider />
        <LoginButton next={safeNext} variant="secondary" />
        <div className="mt-4">
          <AuthError message={error ? "We couldn't sign you in. Please try again." : null} />
        </div>
      </AuthCard>
    </>
  );
}
