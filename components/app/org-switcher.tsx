"use client";

import { useTransition } from "react";
import Link from "next/link";
import { ArrowLeftRight, Check, Loader2, Plus } from "lucide-react";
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
      tone: {
        active: "bg-yellow text-ink ring-1 ring-ink/10 ring-inset",
        idle: "bg-gray-100 text-ink-soft ring-1 ring-gray-200 ring-inset",
      },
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

export interface OrgSwitcherLabels {
  label: string;
  create: string;
  heading: string;
  switchCue: string;
  newCue: string;
}

/**
 * Workspace switcher at the top of the sidebar: the active organization as a card (initials tile, name wrapping to
 * two lines) with a footer strip showing your role and what the org manages, plus a worded cue, "Switch" (or "New"
 * when you only belong to one), instead of a bare icon. The menu lists every organization with a check on the
 * current one, then "Create". Switching calls `onSwitch` (a Server Action from the layout), which updates the user's
 * active-org preference.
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
  labels: OrgSwitcherLabels;
}) {
  const [pending, startTransition] = useTransition();
  const active = orgs.find((o) => o.id === activeId) ?? orgs[0];
  const canSwitch = orgs.length > 1;
  const CueIcon = pending ? Loader2 : canSwitch ? ArrowLeftRight : Plus;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={labels.label}
        aria-busy={pending || undefined}
        disabled={pending}
        className={cn(
          "group flex w-full flex-col overflow-hidden rounded-2xl border border-gray-200 bg-paper text-left shadow-xs",
          "transition-[box-shadow,border-color] duration-150 hover:border-gray-300 hover:shadow-card",
          "focus-visible:ring-3 focus-visible:ring-ink/30 focus-visible:outline-none",
          "data-popup-open:border-ink/20 data-popup-open:shadow-card",
        )}
      >
        <span className="flex items-center gap-3 p-3">
          <OrgAvatar name={active.name} size="md" tone="active" />
          <span className="line-clamp-2 min-w-0 flex-1 font-heading text-sm leading-snug font-bold break-words text-ink">
            {active.name}
          </span>
        </span>
        <span className="flex items-center justify-between gap-2 border-t border-gray-100 bg-canvas px-3 py-2 text-xs">
          <span className="min-w-0 truncate text-muted-foreground">
            <span className="font-semibold text-ink-soft">{active.roleLabel}</span>
            {active.kindLabel && <> · {active.kindLabel}</>}
          </span>
          <span
            data-slot="switch-cue"
            className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-semibold text-ink transition-colors group-hover:bg-yellow-soft group-data-popup-open:bg-yellow-soft"
          >
            <CueIcon aria-hidden className={cn("size-3.5", pending && "motion-safe:animate-spin")} />
            {canSwitch ? labels.switchCue : labels.newCue}
          </span>
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-(--anchor-width) min-w-64 p-1.5">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center justify-between px-2 py-1.5 text-[0.6875rem] font-bold tracking-[0.08em] text-gray-500 uppercase">
            {labels.heading}
            <span className="rounded-full bg-gray-100 px-1.5 py-px text-[0.6875rem] tracking-normal text-ink-soft tabular-nums">
              {orgs.length}
            </span>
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
