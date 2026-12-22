import type { ReactNode } from "react";

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6">
      <div className="flex items-start justify-between gap-4">
        <h1 className="min-w-0 text-title break-words">{title}</h1>
        {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
      </div>
      {/* Below both, so it has the full width on phones. */}
      {subtitle && <div className="flex items-center gap-1.5 text-body text-text-secondary">{subtitle}</div>}
    </div>
  );
}
