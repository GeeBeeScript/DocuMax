import { PillButton } from "@/components/brand/pill-button";
import { StickyNote } from "@/components/brand/sticky-note";
import { CheckList } from "@/components/marketing/check-list";
import { MarketingSection } from "@/components/marketing/marketing-section";
import { tryDemoCopy, type DemoErrorCode } from "@/content/try-demo";
import type { DemoKind } from "@/lib/demo/samples";
import { cn } from "@/lib/utils";

/**
 * The /demo page body: one card per workspace kind, each a plain form POST to /demo/start (works without
 * JavaScript). `highlight` comes from ?kind= on links from the persona pages.
 */
export function DemoLauncher({ highlight, error }: { highlight?: DemoKind; error?: DemoErrorCode }) {
  const copy = tryDemoCopy.page;
  return (
    <MarketingSection
      intro={{ eyebrow: copy.eyebrow, title: copy.title, description: copy.description }}
      size="narrow"
      className="pt-12 md:pt-20"
    >
      {error && (
        <p
          role="alert"
          className="mb-8 rounded-xl bg-yellow-soft px-4 py-3 text-center font-semibold text-ink"
        >
          {copy.errors[error]}
        </p>
      )}
      <p className="mb-4 text-center font-heading font-semibold">{copy.choose}</p>
      <div className="grid gap-6 md:grid-cols-2">
        {copy.options.map((option, i) => (
          <StickyNote
            key={option.kind}
            color={i === 0 ? "yellow" : "blue"}
            className={cn(
              "flex flex-col gap-3 p-6",
              highlight === option.kind && "ring-3 ring-ink/40 ring-offset-2",
            )}
          >
            <h2 className="font-heading text-xl font-bold">{option.title}</h2>
            <p className="flex-1 text-ink-soft">{option.description}</p>
            <form method="post" action="/demo/start">
              <input type="hidden" name="kind" value={option.kind} />
              <PillButton type="submit" className="w-full">
                {option.button}
              </PillButton>
            </form>
          </StickyNote>
        ))}
      </div>
      <CheckList items={copy.notes} className="mx-auto mt-10 max-w-xl text-sm" />
    </MarketingSection>
  );
}
