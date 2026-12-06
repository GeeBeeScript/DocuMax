import { formatCents, type Cents } from "@/lib/calc/money";
import { cn } from "@/lib/utils";

export type ScannedBillMockProps = {
  provider: string;
  account: string;
  period: string;
  amountDue: Cents;
  className?: string;
};

/** A photocopied utility bill (greyish, low-contrast) with a hand-applied PAID stamp - the "scan" input. */
export function ScannedBillMock({ provider, account, period, amountDue, className }: ScannedBillMockProps) {
  return (
    <div
      aria-hidden
      className={cn(
        "relative w-52 bg-gray-50 p-4 text-[9px] text-gray-600 shadow-note",
        // faint photocopy speckle
        "bg-[radial-gradient(var(--color-gray-200)_0.5px,transparent_0.5px)] bg-size-[5px_5px]",
        className,
      )}
    >
      <p className="font-heading text-[11px] font-bold text-gray-700">{provider}</p>
      <p>{account}</p>
      <p className="mt-2 font-semibold tracking-wide text-gray-700 uppercase">Statement of service</p>
      <p>{period}</p>
      <div className="mt-3 space-y-1.5">
        <div className="h-1 w-full rounded bg-gray-300" />
        <div className="h-1 w-5/6 rounded bg-gray-300" />
        <div className="h-1 w-2/3 rounded bg-gray-300" />
        <div className="h-1 w-4/5 rounded bg-gray-300" />
      </div>
      <p className="mt-3 flex justify-between border-t border-gray-300 pt-2 font-bold text-gray-700">
        <span>AMOUNT DUE</span>
        <span className="tabular-nums">{formatCents(amountDue)}</span>
      </p>
      <span className="absolute right-3 bottom-8 -rotate-12 rounded border-2 border-danger/60 px-2 py-0.5 font-heading text-sm font-extrabold tracking-widest text-danger/60">
        PAID
      </span>
    </div>
  );
}
