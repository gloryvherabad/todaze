import type { Metadata } from "next";
import { isSafePath } from "@/lib/safe-path";
import { LoginButton } from "./LoginButton";
import { NativeAuthListener } from "./NativeAuthListener";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const { error, next } = await searchParams;

  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <NativeAuthListener />
      <div className="w-full max-w-sm text-center">
        <h1 className="text-title">todaze</h1>
        <p className="mt-2 text-body text-text-secondary">A calm place for today&apos;s tasks.</p>
        <div className="mt-8">
          <LoginButton next={next && isSafePath(next) ? next : undefined} />
        </div>
        {error && (
          <p role="alert" className="mt-4 text-secondary text-error">
            We couldn&apos;t sign you in. Please try again.
          </p>
        )}
      </div>
    </main>
  );
}
