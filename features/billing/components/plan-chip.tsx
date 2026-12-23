import Link from "next/link";
import { AlertTriangle, Crown, Sparkles, Zap } from "lucide-react";
import { cva } from "class-variance-authority";
import { shellCopy } from "@/content/app";
import { cn } from "@/lib/utils";
import type { PlanChipModel } from "../plan-chip";

const chip = cva(
  "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:ring-3 focus-visible:ring-ink/30 focus-visible:outline-none",
  {
    variants: {
      tone: {
        trial: "bg-yellow-soft text-ink hover:bg-yellow",
        free: "bg-yellow text-ink hover:bg-yellow-hover",
        paid: "bg-gray-100 text-ink hover:bg-gray-200",
        attention: "bg-danger-soft text-danger hover:bg-danger-soft/70",
      },
    },
  },
);

const ICONS = { trial: Sparkles, free: Zap, paid: Crown, attention: AlertTriangle } as const;

/** The organization's plan in the top bar (trial days left, "Upgrade" on Free), linking to billing. */
export function PlanChip({ model, className }: { model: PlanChipModel; className?: string }) {
  const Icon = ICONS[model.tone];
  return (
    <Link
      href="/app/settings/billing"
      title={shellCopy.planChip.viewBilling}
      className={cn(chip({ tone: model.tone }), className)}
    >
      <Icon aria-hidden className="size-4 shrink-0" />
      {model.label}
    </Link>
  );
}
