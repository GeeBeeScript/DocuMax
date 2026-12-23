import { Check, PartyPopper } from "lucide-react";
import { PillButton } from "@/components/brand/pill-button";
import { ConfettiBurst } from "@/components/motion/confetti-burst";
import { billingCopy } from "@/content/app";

/**
 * The moment an organization's first payment is confirmed (billing page, `?checkout=success` once the webhook has
 * landed): a dark card with a confetti burst, what the plan unlocks, and the next step. Announced to screen readers
 * as a status; the confetti respects reduced motion.
 */
export function PlanCelebration({
  planName,
  documentsPerMonth,
  seats,
}: {
  planName: string;
  documentsPerMonth: number | null;
  seats: number | null;
}) {
  const copy = billingCopy.celebration;
  const unlocked = [copy.documents(documentsPerMonth), copy.seats(seats), copy.everything];

  return (
    <section
      role="status"
      aria-labelledby="plan-celebration-title"
      className="relative isolate overflow-hidden rounded-3xl bg-ink p-6 text-paper shadow-lift sm:p-8"
    >
      {/* Soft yellow glow behind the icon (decorative). */}
      <div
        aria-hidden
        className="absolute -top-24 -right-16 -z-10 size-72 rounded-full bg-yellow/25 blur-3xl"
      />
      <ConfettiBurst />
      <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
        <span
          aria-hidden
          className="grid size-14 shrink-0 place-items-center rounded-2xl bg-yellow text-ink shadow-note"
        >
          <PartyPopper className="size-7" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold tracking-widest text-yellow uppercase">{copy.eyebrow}</p>
            <h2 id="plan-celebration-title" className="font-heading text-3xl font-extrabold sm:text-4xl">
              {copy.title(planName)}
            </h2>
            <p className="max-w-prose text-paper/80">{copy.body(planName)}</p>
          </div>
          <div className="flex flex-col gap-3">
            <p className="text-sm font-semibold text-paper/70">{copy.unlockedLabel}</p>
            <ul className="flex flex-wrap gap-2">
              {unlocked.map((item) => (
                <li
                  key={item}
                  className="inline-flex items-center gap-2 rounded-full bg-paper/10 px-3 py-1.5 text-sm font-semibold ring-1 ring-paper/15"
                >
                  <span className="grid size-5 place-items-center rounded-full bg-yellow text-ink">
                    <Check className="size-3.5" aria-hidden />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-wrap gap-3">
            <PillButton href="/app/documents" variant="yellow">
              {copy.cta}
            </PillButton>
            <PillButton href="/app/settings/billing" variant="ghost" className="text-paper hover:bg-paper/10">
              {copy.dismiss}
            </PillButton>
          </div>
        </div>
      </div>
    </section>
  );
}
