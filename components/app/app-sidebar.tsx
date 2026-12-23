import type { ReactNode } from "react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";

/**
 * Left sidebar (Miro dashboard pattern) in three bands on one spacing scale (p-4 / gap-4): logo + workspace switcher,
 * navigation (scrolls on its own when the window is short), and a footer pinned to the bottom (usage meter).
 * Slots keep it free of data fetching; the layout passes the switcher, nav and footer in.
 */
export function AppSidebar({
  switcher,
  nav,
  footer,
  className,
}: {
  switcher: ReactNode;
  nav: ReactNode;
  /** Pinned to the bottom (usage meter). */
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex h-full min-h-0 flex-col", className)}>
      <div className="flex shrink-0 flex-col gap-4 p-4 pb-3">
        <Link
          href="/app"
          aria-label="DocuMax dashboard"
          className="flex h-9 items-center self-start rounded-lg px-1.5 focus-visible:ring-3 focus-visible:ring-ink/30 focus-visible:outline-none"
        >
          <Logo />
        </Link>
        {switcher}
      </div>
      <div
        data-slot="sidebar-scroll"
        className="min-h-0 flex-1 [scrollbar-width:thin] [scrollbar-gutter:stable] overflow-y-auto overscroll-contain border-t border-gray-100 px-4 py-3"
      >
        {nav}
      </div>
      {footer && <div className="shrink-0 border-t border-gray-100 p-4">{footer}</div>}
    </div>
  );
}
