import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Page title row for app screens: heading, optional description, actions on the right. */
export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="flex max-w-2xl min-w-0 flex-col gap-1.5 sm:flex-1 sm:basis-80">
        <h1 className="text-3xl font-extrabold tracking-tight text-balance">{title}</h1>
        {description && <p className="text-pretty text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
