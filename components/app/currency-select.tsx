"use client";

import { useCallback, useEffect, useState } from "react";
import { SelectField } from "@/components/app/select-field";
import { BASE_CURRENCY } from "@/lib/billing/plans";
import {
  DISPLAY_CURRENCIES,
  isDisplayCurrency,
  type DisplayCurrency,
  type FxRates,
} from "@/lib/fx/currencies";

const STORAGE_KEY = "documax.currency";

/** The viewer's display currency: USD by default, remembered in this browser (a convenience — never required). */
export function useDisplayCurrency(rates: FxRates | null) {
  const [currency, setCurrency] = useState<DisplayCurrency>(BASE_CURRENCY);
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved && isDisplayCurrency(saved) && rates?.rates[saved]) setCurrency(saved);
    } catch {
      // storage blocked — stay on USD
    }
  }, [rates]);
  const choose = useCallback((next: DisplayCurrency) => {
    setCurrency(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // storage blocked — the choice lasts for this page view
    }
  }, []);
  return [currency, choose] as const;
}

/** Currency picker for price estimates; only currencies with a rate today are offered. Hidden without rates. */
export function CurrencySelect({
  id,
  value,
  onChange,
  rates,
  className,
}: {
  id: string;
  value: DisplayCurrency;
  onChange: (currency: DisplayCurrency) => void;
  rates: FxRates | null;
  className?: string;
}) {
  if (!rates) return null;
  const options = DISPLAY_CURRENCIES.filter((c) => rates.rates[c.code]).map((c) => ({
    value: c.code,
    label: `${c.code} — ${c.label}`,
  }));
  if (options.length < 2) return null;
  return (
    <SelectField
      id={id}
      label="Currency"
      hideLabel
      options={options}
      value={value}
      onChange={(e) => isDisplayCurrency(e.target.value) && onChange(e.target.value)}
      className={className}
    />
  );
}
