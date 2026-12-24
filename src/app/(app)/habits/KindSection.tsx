"use client";

import type { ReactNode } from "react";

/** One kind of task on the page: its heading, its own group pills, then the open tab's panel. */
export function KindSection({
  title,
  description,
  count,
  pills,
  panel,
  children,
}: {
  title: string;
  description: string;
  count: number | null;
  pills: ReactNode;
  panel: { id: string; labelledBy: string };
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="mt-10 first:mt-0">
      {/* The page title already names the kind, so its heading is for screen readers only. */}
      <h2 className="sr-only">
        {title}
        {count !== null && ` (${count})`}
      </h2>
      <p className="sr-only">{description}</p>
      {pills && <div>{pills}</div>}
      <div role={pills ? "tabpanel" : undefined} id={pills ? panel.id : undefined} aria-labelledby={pills ? panel.labelledBy : undefined} className="mt-3 min-w-0">
        {children}
      </div>
    </section>
  );
}
