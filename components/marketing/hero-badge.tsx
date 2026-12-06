import Link from "next/link";
import { Building2, HardHat } from "lucide-react";
import { cva } from "class-variance-authority";
import type { HeroContent } from "@/content/types";
import type { EntityKind } from "@/lib/entities/labels";
import { cn } from "@/lib/utils";

/** Same icons the app uses for each entity kind (dashboard, onboarding). */
const KIND_ICONS = { property: Building2, job: HardHat } satisfies Record<EntityKind, unknown>;

const chip = cva(
  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs whitespace-nowrap text-ink min-[380px]:px-3 min-[380px]:text-sm transition-[transform,background-color] duration-150 hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow motion-reduce:transition-none motion-reduce:hover:translate-y-0",
  {
    variants: {
      tone: { yellow: "bg-yellow hover:bg-yellow-hover", paper: "bg-paper hover:bg-yellow-soft" },
    },
  },
);

const shell = "inline-flex items-center rounded-full bg-ink text-sm font-semibold text-paper shadow-card";

/**
 * The small label above a hero headline: an ink pill. With `audiences` (home page) it holds one linked chip per
 * audience - "Built for [Property managers] [Contractors]"; otherwise the badge text with its entity icon.
 */
export function HeroBadge({
  badge,
  badgeKind,
  audiences,
}: Pick<HeroContent, "badge" | "badgeKind" | "audiences">) {
  if (audiences) {
    return (
      <nav aria-label={audiences.label} className={cn(shell, "gap-1 p-1")}>
        <span className="hidden pr-1 pl-3 text-paper/75 sm:inline">{audiences.label}</span>
        {audiences.items.map((item, index) => {
          const Icon = KIND_ICONS[item.kind];
          return (
            <Link
              key={item.href}
              href={item.href}
              className={chip({ tone: index === 0 ? "yellow" : "paper" })}
            >
              <Icon aria-hidden className="size-3.5 shrink-0 min-[380px]:size-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    );
  }
  if (!badge) return null;
  const Icon = badgeKind ? KIND_ICONS[badgeKind] : null;
  return (
    <span className={cn(shell, "gap-2 py-1 pr-3.5", Icon ? "pl-1" : "pl-3.5")}>
      {Icon && (
        <span className="grid size-6 place-items-center rounded-full bg-yellow text-ink">
          <Icon aria-hidden className="size-3.5" />
        </span>
      )}
      {badge}
    </span>
  );
}
