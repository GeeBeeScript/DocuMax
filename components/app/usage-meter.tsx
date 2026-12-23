import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * This month's documents against the plan's cap (sidebar, billing page). Turns yellow from 80% and red at the cap;
 * an unlimited plan shows the count only. Labels arrive from content.
 */
export function UsageMeter({
  used,
  cap,
  label,
  caption,
  href,
  title,
  className,
}: {
  used: number;
  /** null = unlimited */
  cap: number | null;
  /** Accessible description, e.g. "12 of 25 documents used this month". */
  label: string;
  /** Visible text under the bar, e.g. "12 of 25". */
  caption: string;
  href?: string;
  /** Card form (sidebar): a heading on the left and the caption on the right, above the bar. */
  title?: string;
  className?: string;
}) {
  const ratio = cap ? Math.min(used / cap, 1) : 0;
  const tone =
    cap == null ? "bg-ink" : ratio >= 1 ? "bg-danger" : ratio >= 0.8 ? "bg-yellow-hover" : "bg-ink";
  const over = cap != null && ratio >= 1;
  const bar = (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={cap ?? used}
      aria-valuenow={used}
      className={cn("h-1.5 w-full overflow-hidden rounded-full", title ? "bg-gray-200" : "bg-gray-100")}
    >
      <div
        className={cn("h-full rounded-full", tone)}
        style={{ width: `${cap == null ? 100 : ratio * 100}%` }}
      />
    </div>
  );
  const captionText = (
    <span className={cn("text-xs text-muted-foreground tabular-nums", over && "font-semibold text-danger")}>
      {caption}
    </span>
  );
  const body = title ? (
    <>
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-semibold text-ink-soft">{title}</span>
        {captionText}
      </span>
      {bar}
    </>
  ) : (
    <>
      {bar}
      <p className="leading-none">{captionText}</p>
    </>
  );
  const frame = title
    ? "flex flex-col gap-2 rounded-xl border border-gray-200 bg-canvas p-3"
    : "flex flex-col gap-1.5";
  return href ? (
    <Link
      href={href}
      className={cn(
        frame,
        title ? "transition-colors hover:border-gray-300 hover:bg-paper" : "rounded-lg p-2 hover:bg-gray-50",
        "focus-visible:ring-3 focus-visible:ring-ink/30 focus-visible:outline-none",
        className,
      )}
    >
      {body}
    </Link>
  ) : (
    <div className={cn(frame, className)}>{body}</div>
  );
}
