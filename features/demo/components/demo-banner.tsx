import { FlaskConical } from "lucide-react";
import { PillButton } from "@/components/brand/pill-button";
import { tryDemoCopy } from "@/content/try-demo";

/** Shown at the top of every app page in a demo workspace: what it is, when it goes, and the way out. */
export function DemoBanner({ expiresAt, onLeave }: { expiresAt: string; onLeave: () => Promise<void> }) {
  const hoursLeft = Math.max(1, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 3_600_000));
  return (
    <div
      role="region"
      aria-label={tryDemoCopy.banner.label}
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 bg-ink px-4 py-2 text-sm text-paper"
    >
      <span className="flex items-center gap-2">
        <FlaskConical aria-hidden className="size-4 text-yellow" />
        <strong className="font-heading">{tryDemoCopy.banner.label}</strong>
        <span className="text-paper/80">{tryDemoCopy.banner.text(hoursLeft)}</span>
      </span>
      <form action={onLeave}>
        <PillButton type="submit" size="sm" variant="yellow">
          {tryDemoCopy.banner.cta}
        </PillButton>
      </form>
    </div>
  );
}
