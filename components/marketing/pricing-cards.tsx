"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { CurrencySelect, useDisplayCurrency } from "@/components/app/currency-select";
import { PillButton } from "@/components/brand/pill-button";
import { SegmentedToggle } from "@/components/brand/segmented-toggle";
import { currencyNote, priceLine } from "@/content/pricing";
import { PLANS, chargePerCycle, type BillingInterval, type Plan } from "@/lib/billing/plans";
import type { DisplayCurrency, FxRates } from "@/lib/fx/currencies";
import { displayPrice } from "@/lib/fx/display";
import type { PlanCardContent } from "@/content/types";
import { cn } from "@/lib/utils";

function PriceLine({
  plan,
  interval,
  currency,
  rates,
}: {
  plan: Plan;
  interval: BillingInterval;
  currency: DisplayCurrency;
  rates: FxRates | null;
}) {
  if (!plan.price) {
    return <p className="font-heading text-4xl font-extrabold">{priceLine.custom}</p>;
  }
  const amount = plan.price[interval];
  const charge = chargePerCycle(plan, interval);
  return (
    <div>
      <p className="flex items-baseline gap-1">
        <span className="font-heading text-4xl font-extrabold tabular-nums">
          {displayPrice(amount, currency, rates).text}
        </span>
        <span className="text-sm text-muted-foreground">{priceLine.perMonth}</span>
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        {amount === 0
          ? priceLine.freeForever
          : interval === "yearly" && charge !== null
            ? priceLine.billedYearly(displayPrice(charge, currency, rates).text)
            : priceLine.billedMonthly}
      </p>
    </div>
  );
}

export function PlanCard({
  card,
  interval,
  currency = "USD",
  rates = null,
}: {
  card: PlanCardContent;
  interval: BillingInterval;
  currency?: DisplayCurrency;
  rates?: FxRates | null;
}) {
  const plan = PLANS[card.planId];
  return (
    <article
      aria-labelledby={`plan-${plan.id}`}
      className={cn(
        "relative flex h-full flex-col gap-6 rounded-3xl border bg-paper p-6",
        card.highlighted ? "border-2 border-ink shadow-lift" : "border-gray-200 shadow-card",
      )}
    >
      {card.badge && (
        <span className="absolute -top-3 left-6 rounded-full bg-yellow px-3 py-1 text-xs font-bold text-ink">
          {card.badge}
        </span>
      )}
      <div className="flex flex-col gap-2">
        <h2 id={`plan-${plan.id}`} className="text-2xl font-bold">
          {plan.name}
        </h2>
        <p className="min-h-10 text-sm text-muted-foreground">{card.tagline}</p>
      </div>
      <PriceLine plan={plan} interval={interval} currency={currency} rates={rates} />
      <p className="text-sm font-semibold">
        {plan.documentsPerMonth === null
          ? "Custom document volume"
          : `${plan.documentsPerMonth.toLocaleString("en-US")} documents / month`}
        {plan.seats !== null && (
          <span className="font-normal text-muted-foreground">
            {" "}
            · {plan.seats} {plan.seats === 1 ? "seat" : "seats"}
          </span>
        )}
      </p>
      <PillButton href={card.cta.href} variant={card.highlighted ? "primary" : "outline"} className="w-full">
        {card.cta.label}
      </PillButton>
      <div className="border-t border-gray-200 pt-5">
        <p className="mb-3 text-sm font-semibold">{card.featuresHeading}</p>
        <ul className="flex flex-col gap-2.5">
          {card.features.map((f) => (
            <li key={f} className="flex items-start gap-2 text-sm">
              <Check className="mt-0.5 size-4 shrink-0 text-ink" strokeWidth={2.5} />
              {f}
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

const rateDate = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(iso));

/**
 * Monthly/yearly toggle, currency picker and plan cards. Prices and caps come from lib/billing/plans (USD);
 * other currencies are estimates at today's rates (`rates`, fetched on the server - null shows USD only).
 */
export function PricingCards({
  cards,
  rates = null,
  className,
}: {
  cards: readonly PlanCardContent[];
  rates?: FxRates | null;
  className?: string;
}) {
  const [interval, setInterval] = useState<BillingInterval>("yearly");
  const [currency, setCurrency] = useDisplayCurrency(rates);

  return (
    <div className={cn("flex flex-col items-center gap-10", className)}>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <SegmentedToggle
          aria-label="Billing interval"
          value={interval}
          onValueChange={setInterval}
          options={[
            { value: "monthly", label: "Monthly" },
            { value: "yearly", label: "Yearly", badge: "2 months free" },
          ]}
        />
        <CurrencySelect id="pricing-currency" value={currency} onChange={setCurrency} rates={rates} />
      </div>
      <div className="grid w-full gap-6 pt-3 md:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <PlanCard key={card.planId} card={card} interval={interval} currency={currency} rates={rates} />
        ))}
      </div>
      {rates && currency !== "USD" && (
        <p className="max-w-2xl text-center text-xs text-muted-foreground" aria-live="polite">
          {currencyNote.estimate(currency, rateDate(rates.updatedAt))}{" "}
          <a
            href={currencyNote.attribution.href}
            className="underline underline-offset-2"
            rel="noopener noreferrer"
            target="_blank"
          >
            {currencyNote.attribution.label}
          </a>
        </p>
      )}
    </div>
  );
}
