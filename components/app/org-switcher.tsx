"use client";

import { useTransition } from "react";
import Link from "next/link";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { cva } from "class-variance-authority";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { initials } from "./initials";

export interface OrgOption {
  id: string;
  name: string;
  roleLabel: string;
  /** What the org manages ("Properties" / "Jobs"), shown next to the role. */
  kindLabel?: string;
}

const avatar = cva(
  "flex shrink-0 items-center justify-center font-heading font-extrabold tracking-tight select-none",
  {
    variants: {
      size: { md: "size-10 rounded-xl text-sm", sm: "size-8 rounded-lg text-xs" },
      tone: { active: "bg-yellow text-ink", idle: "bg-gray-100 text-ink-soft" },
    },
  },
);

function OrgAvatar({ name, size, tone }: { name: string; size: "md" | "sm"; tone: "active" | "idle" }) {
  return (
    <span aria-hidden className={avatar({ size, tone })}>
      {initials(name, "?")}
    </span>
  );
}

/**
 * Workspace switcher (Miro's top-left board switcher): the active organization as a card (initials, name, role and
 * kind); the menu lists every organization plus "create". Switching calls `onSwitch` (a Server Action passed in by
 * the layout), which updates the user's active-org preference.
 */
export function OrgSwitcher({
  orgs,
  activeId,
  onSwitch,
  labels,
}: {
  orgs: readonly OrgOption[];
  activeId: string;
  onSwitch: (orgId: string) => Promise<unknown>;
  labels: { label: string; create: string };
}) {
  const [pending, startTransition] = useTransition();
  const active = orgs.find((o) => o.id === activeId) ?? orgs[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={labels.label}
        aria-busy={pending || undefined}
        disabled={pending}
        className={cn(
          "group flex w-full items-center gap-3 rounded-2xl border border-gray-200 bg-canvas p-2.5 text-left",
          "transition-[background-color,box-shadow,border-color] duration-150 hover:border-gray-300 hover:bg-paper hover:shadow-card",
          "focus-visible:ring-3 focus-visible:ring-ink/30 focus-visible:outline-none",
          "data-popup-open:border-gray-300 data-popup-open:bg-paper data-popup-open:shadow-card",
          pending && "opacity-70",
        )}
      >
        <OrgAvatar name={active.name} size="md" tone="active" />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="truncate font-heading text-sm leading-tight font-bold text-ink">
            {active.name}
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <span className="rounded-full bg-paper px-2 py-0.5 font-semibold text-ink-soft ring-1 ring-gray-200 group-hover:bg-canvas">
              {active.roleLabel}
            </span>
            {active.kindLabel && <span className="truncate">{active.kindLabel}</span>}
          </span>
        </span>
        <span className="grid size-7 shrink-0 place-items-center rounded-lg text-gray-500 transition-colors group-hover:bg-gray-100 group-hover:text-ink">
          <ChevronsUpDown className="size-4" aria-hidden />
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-(--anchor-width) min-w-60 p-1.5">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2 py-1.5 text-xs font-semibold tracking-wide text-gray-500 uppercase">
            {labels.label}
          </DropdownMenuLabel>
          {orgs.map((org) => {
            const current = org.id === activeId;
            return (
              <DropdownMenuItem
                key={org.id}
                onClick={() => !current && startTransition(() => onSwitch(org.id).then(() => undefined))}
                className={cn("gap-3 rounded-xl px-2 py-2", current && "bg-yellow-soft/60")}
              >
                <OrgAvatar name={org.name} size="sm" tone={current ? "active" : "idle"} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold text-ink">{org.name}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {org.kindLabel ? `${org.roleLabel} · ${org.kindLabel}` : org.roleLabel}
                  </span>
                </span>
                <Check className={cn("size-4 text-ink", !current && "invisible")} aria-hidden />
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
        <DropdownMenuSeparator className="my-1.5" />
        <DropdownMenuItem render={<Link href="/onboarding" />} className="gap-3 rounded-xl px-2 py-2">
          <span
            aria-hidden
            className="grid size-8 shrink-0 place-items-center rounded-lg border border-dashed border-gray-300 text-ink-soft"
          >
            <Plus className="size-4" />
          </span>
          <span className="text-sm font-semibold text-ink">{labels.create}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
