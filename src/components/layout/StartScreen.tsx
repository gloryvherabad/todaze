import { CloudOff } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";

export type StartState =
  | "loading"
  /** Nothing saved on this device yet, and no connection to load it. */
  | "offline"
  | "failed"
  /** Loaded, but there's no profile: the database isn't set up. */
  | "setup";

const TEXT: Record<Exclude<StartState, "loading">, { title: string; body: string }> = {
  offline: {
    title: "Connect to the internet once",
    body: "todaze needs a connection the first time you open it on this device. After that it works offline.",
  },
  failed: {
    title: "Couldn't load your tasks",
    body: "The server didn't answer. Your data is safe. Try again in a moment.",
  },
  setup: {
    title: "Your profile couldn't be loaded",
    body: "Make sure the database setup has been run, then try again.",
  },
};

/** Shown while this device's data opens, and when it can't. */
export function StartScreen({ state, onRetry }: { state: StartState; onRetry: () => void }) {
  if (state === "loading") {
    return (
      <main className="flex min-h-dvh items-center justify-center text-text-secondary">
        <Spinner className="size-5" label="Opening todaze" />
      </main>
    );
  }
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <CloudOff className="size-8 text-text-disabled" aria-hidden />
      <h1 className="mt-3 text-heading">{TEXT[state].title}</h1>
      <p className="mt-1 max-w-sm text-body text-text-secondary">{TEXT[state].body}</p>
      <Button className="mt-5" onClick={onRetry}>
        Try again
      </Button>
    </main>
  );
}
