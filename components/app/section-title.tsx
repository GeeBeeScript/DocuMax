"use client";

import { usePathname } from "next/navigation";
import { appNav, type AppNavItem } from "@/content/app";
import { entityLabels, type EntityKind } from "@/lib/entities/labels";

/** The nav item a path belongs to: the longest matching href (so /app/settings/billing beats /app). */
export function sectionFor(pathname: string, items: readonly AppNavItem[] = appNav): AppNavItem | null {
  const matches = items.filter((i) =>
    i.href === "/app" ? pathname === "/app" : pathname === i.href || pathname.startsWith(`${i.href}/`),
  );
  return matches.sort((a, b) => b.href.length - a.href.length)[0] ?? null;
}

/**
 * The current section (icon + name) at the start of the top bar, so you always know where you are. Reads
 * `content/app.ts` itself (icons can't be passed from a Server Component); wording follows the org's entity kind.
 */
export function SectionTitle({ entityKind }: { entityKind: EntityKind }) {
  const pathname = usePathname();
  const item = sectionFor(pathname);
  if (!item) return null;
  const Icon = item.iconByKind?.[entityKind] ?? item.icon;
  const label = typeof item.label === "function" ? item.label(entityLabels(entityKind)) : item.label;
  return (
    <p className="flex min-w-0 items-center gap-2.5 font-heading text-base font-bold text-ink">
      <span
        aria-hidden
        className="grid size-8 shrink-0 place-items-center rounded-lg bg-yellow-soft text-ink"
      >
        <Icon className="size-4" />
      </span>
      <span className="truncate">{label}</span>
    </p>
  );
}
