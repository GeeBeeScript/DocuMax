import { formatCents, type Cents } from "@/lib/calc/money";
import { cn } from "@/lib/utils";

export type ReceiptMockProps = {
  store: string;
  location: string;
  date: string;
  items: readonly { name: string; amount: Cents }[];
  tax: Cents;
  total: Cents;
  className?: string;
};

/** Narrow thermal till receipt with a torn (zigzag) bottom edge - a typical "messy input". */
export function ReceiptMock({ store, location, date, items, tax, total, className }: ReceiptMockProps) {
  return (
    <div aria-hidden className={cn("w-40 font-mono text-[9px] leading-snug text-ink-soft", className)}>
      <div className="bg-paper px-3 pt-3 pb-2 shadow-note">
        <p className="text-center text-[10px] font-bold tracking-wide text-ink uppercase">{store}</p>
        <p className="text-center">{location}</p>
        <p className="mt-1 text-center">{date}</p>
        <div className="my-2 border-t border-dashed border-gray-300" />
        <ul className="space-y-0.5">
          {items.map((i) => (
            <li key={i.name} className="flex justify-between gap-2">
              <span className="truncate">{i.name}</span>
              <span className="tabular-nums">{formatCents(i.amount)}</span>
            </li>
          ))}
        </ul>
        <div className="my-2 border-t border-dashed border-gray-300" />
        <p className="flex justify-between">
          <span>TAX</span>
          <span className="tabular-nums">{formatCents(tax)}</span>
        </p>
        <p className="flex justify-between font-bold text-ink">
          <span>TOTAL</span>
          <span className="tabular-nums">{formatCents(total)}</span>
        </p>
        {/* barcode */}
        <div className="mx-auto mt-3 h-6 w-28 bg-[repeating-linear-gradient(90deg,var(--color-ink)_0_1px,transparent_1px_3px,var(--color-ink)_3px_5px,transparent_5px_6px)] opacity-70" />
        <p className="mt-1 text-center">THANK YOU</p>
      </div>
      {/* torn edge */}
      <div className="h-2 bg-[linear-gradient(135deg,var(--color-paper)_50%,transparent_50%),linear-gradient(225deg,var(--color-paper)_50%,transparent_50%)] bg-size-[8px_8px] bg-repeat-x" />
    </div>
  );
}
