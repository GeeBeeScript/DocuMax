"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { appNav, appNavGroups, type AppNavItem } from "@/content/app";
import type { OrgRole } from "@/lib/auth/roles";
import { entityLabels, type EntityKind } from "@/lib/entities/labels";
import { cn } from "@/lib/utils";

/**
 * Sidebar navigation in labelled groups ("Workspace" for daily work, "Manage" for team and settings); the active
 * item gets the yellow-soft highlight. Reads `content/app.ts` itself because nav items hold icon components, which
 * can't be passed from a Server Component as props. Entity wording/icons follow the org's mode; items limited to some
 * roles are hidden from the others, and a group with nothing visible is dropped.
 */
export function AppNav({
  entityKind,
  role,
  items = appNav,
}: {
  entityKind: EntityKind;
  role?: OrgRole;
  items?: readonly AppNavItem[];
}) {
  const pathname = usePathname();
  const labels = entityLabels(entityKind);
  const isActive = (href: string) => (href === "/app" ? pathname === "/app" : pathname.startsWith(href));
  const visible = items.filter((item) => !item.roles || (role != null && item.roles.includes(role)));
  const groups = appNavGroups
    .map((group) => ({ ...group, items: visible.filter((item) => (item.group ?? "workspace") === group.id) }))
    .filter((group) => group.items.length > 0);

  return (
    <nav aria-label="Main" className="flex flex-col gap-5">
      {groups.map((group) => (
        <div key={group.id} className="flex flex-col gap-1">
          <p
            id={`nav-group-${group.id}`}
            className="px-3 pb-1 font-heading text-[0.6875rem] font-bold tracking-[0.08em] text-gray-500 uppercase"
          >
            {group.label}
          </p>
          <ul aria-labelledby={`nav-group-${group.id}`} className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const active = isActive(item.href);
              const Icon = item.iconByKind?.[entityKind] ?? item.icon;
              const label = typeof item.label === "function" ? item.label(labels) : item.label;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group/nav flex h-9 items-center gap-3 rounded-lg px-3 text-sm font-semibold text-ink-soft transition-colors",
                      "hover:bg-gray-100 hover:text-ink focus-visible:ring-3 focus-visible:ring-ink/30 focus-visible:outline-none",
                      active && "bg-yellow-soft text-ink hover:bg-yellow-soft",
                    )}
                  >
                    <Icon
                      className={cn(
                        "size-4 shrink-0 text-gray-500 transition-colors group-hover/nav:text-ink",
                        active && "text-ink",
                      )}
                      aria-hidden
                    />
                    <span className="truncate">{label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
