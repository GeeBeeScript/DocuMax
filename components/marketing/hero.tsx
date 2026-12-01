import type { ReactNode } from "react";
import { Container } from "@/components/brand/section";
import { PillButton } from "@/components/brand/pill-button";
import { YellowMarker } from "@/components/brand/yellow-marker";
import { Reveal } from "@/components/motion/reveal";
import type { HeroContent } from "@/content/types";
import { cn } from "@/lib/utils";
import { EmailCtaForm } from "./email-cta-form";

export type HeroProps = {
  content: HeroContent;
  /** Product visual rendered below the copy (e.g. <ShowcaseVisual />). */
  visual?: ReactNode;
  /**
   * Full-bleed scene rendered behind the copy (e.g. <HeroDocuments />). Turns the hero into a dotted board with
   * the headline and CTA overlaid on top; the backdrop owns its own masking so the copy stays readable.
   */
  backdrop?: ReactNode;
  className?: string;
};

/** Centered hero: badge, display headline with marker, lead, email CTA, microcopy; optional backdrop or visual. */
export function Hero({ content, visual, backdrop, className }: HeroProps) {
  const { badge, title, description, cta, secondary } = content;
  return (
    <section
      className={cn(
        "relative isolate overflow-hidden",
        backdrop
          ? "flex flex-col justify-center bg-board pt-14 pb-64 md:min-h-[40rem] md:py-24 lg:min-h-[44rem] xl:min-h-[46rem]"
          : "pt-12 pb-16 md:pt-20 md:pb-24",
        className,
      )}
    >
      {backdrop}
      <Container className="flex flex-col items-center text-center">
        {/* No Reveal here: the headline is the LCP element and must paint without JS. */}
        <div className="flex flex-col items-center gap-6">
          {badge && (
            <span className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-paper px-3 py-1 text-sm font-semibold text-ink-soft shadow-card">
              <span aria-hidden className="size-2 rounded-full bg-yellow" />
              {badge}
            </span>
          )}
          <h1
            className={cn(
              "text-display-md font-extrabold text-balance sm:text-display-lg lg:text-display-xl",
              // With a backdrop the copy column is narrower so the side documents stay visible.
              backdrop ? "max-w-3xl" : "max-w-4xl",
            )}
          >
            {title.before} <YellowMarker>{title.marked}</YellowMarker>
            {title.after && <> {title.after}</>}
          </h1>
          <p className="max-w-2xl text-lg text-pretty text-muted-foreground md:text-xl">{description}</p>
        </div>
        <Reveal delay={0.1} className="mt-8 flex w-full flex-col items-center gap-3">
          <EmailCtaForm label={cta.label} placeholder={cta.emailPlaceholder} />
          {cta.microcopy && <p className="text-sm text-gray-500">{cta.microcopy}</p>}
          {secondary && (
            <PillButton href={secondary.href} variant="ghost" size="sm">
              {secondary.label} →
            </PillButton>
          )}
        </Reveal>
      </Container>
      {visual && (
        <Container size="wide" className="mt-12 md:mt-16">
          {visual}
        </Container>
      )}
    </section>
  );
}
