import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard, AuthDivider } from "@/components/auth/AuthCard";
import { isSafePath } from "@/lib/safe-path";
import { LoginButton } from "../login/LoginButton";
import { SignupForm } from "./SignupForm";

export const metadata: Metadata = { title: "Sign up" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safeNext = next && isSafePath(next) ? next : undefined;
  const loginHref = safeNext ? `/login?next=${encodeURIComponent(safeNext)}` : "/login";

  return (
    <AuthCard
      title="Create your account"
      subtitle={
        <>
          Already have an account?{" "}
          <Link href={loginHref} className="text-text underline underline-offset-2">Log in</Link>
        </>
      }
    >
      <SignupForm next={safeNext} />
      <AuthDivider />
      <LoginButton next={safeNext} variant="secondary" />
    </AuthCard>
  );
}
