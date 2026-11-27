import type { Metadata } from "next";
import { SectionHeading } from "@/components/brand/section-heading";
import { CtaBand } from "@/components/marketing/cta-band";
import { Faq } from "@/components/marketing/faq";
import { MarketingSection } from "@/components/marketing/marketing-section";
import { PricingCards } from "@/components/marketing/pricing-cards";
import { PricingTable } from "@/components/marketing/pricing-table";
import { TrustGrid } from "@/components/marketing/trust-grid";
import { comparison, planCards, pricingCta, pricingFaq, pricingHero, security } from "@/content/pricing";
import { getUsdRates } from "@/lib/fx/rates";

export const metadata: Metadata = {
  title: "Pricing",
  description: pricingHero.description,
};

/** Static, re-rendered every 6 hours with fresh exchange rates (lib/fx/rates.ts). */
export const revalidate = 21600;

export default async function PricingPage() {
  const rates = await getUsdRates();
  return (
    <>
      <MarketingSection spacing="md" size="wide" className="pt-12 md:pt-20">
        {/* No Reveal here: the headline is the LCP element and must paint without JS. */}
        <SectionHeading
          as="h1"
          align="center"
          className="mb-10"
          title={pricingHero.title}
          description={pricingHero.description}
        />
        <PricingCards cards={planCards} rates={rates} />
      </MarketingSection>
      <MarketingSection spacing="sm" size="wide">
        <PricingTable groups={comparison} cards={planCards} />
      </MarketingSection>
      <MarketingSection tone="ink" intro={security}>
        <TrustGrid items={security.items} />
      </MarketingSection>
      <MarketingSection intro={pricingFaq}>
        <Faq items={pricingFaq.items} />
      </MarketingSection>
      <CtaBand content={pricingCta} />
    </>
  );
}
