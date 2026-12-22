"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

type Choice = "create" | "decline";

export function AccountChoice({ next }: { next?: string }) {
  const [chosen, setChosen] = useState<Choice | null>(null);

  const option = (choice: Choice, label: string, variant: "primary" | "secondary") => (
    <form method="post" action="/auth/account" onSubmit={() => setChosen(choice)}>
      <input type="hidden" name="choice" value={choice} />
      {next && <input type="hidden" name="next" value={next} />}
      <Button type="submit" variant={variant} className="h-touch w-full" loading={chosen === choice} disabled={chosen !== null}>
        {label}
      </Button>
    </form>
  );

  return (
    <div className="mt-8 space-y-3">
      {option("create", "Create account", "primary")}
      {option("decline", "Use a different account", "secondary")}
    </div>
  );
}
