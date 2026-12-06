import type { CSSProperties, ReactNode } from "react";
import { CollabCursor } from "@/components/brand/collab-cursor";
import { StickyNote } from "@/components/brand/sticky-note";
import { Float } from "@/components/motion/float";
import {
  demoFields,
  demoInvoice,
  demoReceipt,
  demoStatement,
  demoUtilityBill,
  heroNotes,
} from "@/content/demo";
import { cn } from "@/lib/utils";
import { ExtractedFieldsMock } from "./extracted-fields-mock";
import { InvoiceMock } from "./invoice-mock";
import { ReceiptMock } from "./receipt-mock";
import { ScannedBillMock } from "./scanned-bill-mock";
import { StatementMock } from "./statement-mock";

type Side = "left" | "right";

/**
 * One document pinned to the board: absolute position (className), resting tilt, and a staggered
 * entrance that slides in from its own edge on first paint (`animate-doc-in`, pure CSS - runs
 * before hydration, skipped under reduced motion). Optional gentle drift via <Float>.
 */
function Pinned({
  side,
  tilt,
  order,
  drift,
  className,
  children,
}: {
  side: Side;
  tilt: number;
  /** Entrance order (0 = first). */
  order: number;
  drift?: { x: number; y: number; duration: number };
  className: string;
  children: ReactNode;
}) {
  const style = {
    rotate: `${tilt}deg`,
    "--tilt": `${tilt}deg`,
    "--doc-from-x": side === "left" ? "-120px" : "120px",
    animationDelay: `${150 + order * 110}ms`,
  } as CSSProperties;
  return (
    <div data-side={side} className={cn("absolute motion-safe:animate-doc-in", className)} style={style}>
      {drift ? (
        <Float x={drift.x} y={drift.y} duration={drift.duration} delay={order * 0.4}>
          {children}
        </Float>
      ) : (
        children
      )}
    </div>
  );
}

/**
 * Home hero backdrop: real-looking paperwork pinned along both edges of the dotted board - messy inputs on
 * the left (invoice, till receipt, scanned bill, handwritten note), DocuMax output on the right (extracted
 * fields, branded statement, batch-ready note). A horizontal mask fades every document into the board
 * toward the center so the headline and CTA sit on clean canvas. Decorative only (aria-hidden).
 */
export function HeroDocuments() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 select-none">
      {/* Edge columns (md+). The mask keeps the outer bands opaque and fades into the center. */}
      <div
        data-hero-edges=""
        className="absolute inset-0 hidden mask-[linear-gradient(to_right,black_0%,black_14%,transparent_30%,transparent_70%,black_86%,black_100%)] md:block xl:mask-[linear-gradient(to_right,black_0%,black_18%,transparent_32%,transparent_68%,black_82%,black_100%)]"
      >
        {/* ---- left: what comes in ---- */}
        <Pinned
          side="left"
          tilt={-9}
          order={0}
          drift={{ x: 4, y: 8, duration: 9 }}
          className="top-[6%] -left-20 scale-75 lg:-left-12 lg:scale-90 xl:left-0 xl:scale-100"
        >
          <InvoiceMock {...demoInvoice} className="rotate-0" />
        </Pinned>
        <Pinned
          side="left"
          tilt={6}
          order={2}
          drift={{ x: -3, y: 10, duration: 11 }}
          className="top-[38%] -left-10 scale-75 lg:left-8 lg:scale-90 xl:left-[13%] xl:scale-100"
        >
          <ReceiptMock {...demoReceipt} />
        </Pinned>
        <Pinned
          side="left"
          tilt={-4}
          order={4}
          className="-bottom-10 -left-24 scale-75 lg:-left-16 lg:scale-90 xl:-left-4 xl:scale-100"
        >
          <ScannedBillMock {...demoUtilityBill} />
        </Pinned>
        <Pinned
          side="left"
          tilt={-12}
          order={5}
          drift={{ x: 3, y: 6, duration: 7 }}
          className="top-[30%] -left-6 hidden lg:block xl:left-2"
        >
          <StickyNote color="yellow" className="w-32 p-3 text-[11px] leading-snug">
            {heroNotes.input}
          </StickyNote>
        </Pinned>

        {/* ---- right: what DocuMax produces ---- */}
        <Pinned
          side="right"
          tilt={7}
          order={1}
          drift={{ x: -4, y: 9, duration: 10 }}
          className="top-[8%] -right-28 scale-75 lg:-right-16 lg:scale-90 xl:right-0 xl:scale-100"
        >
          <ExtractedFieldsMock fields={demoFields} />
        </Pinned>
        <Pinned
          side="right"
          tilt={-6}
          order={3}
          drift={{ x: 3, y: 10, duration: 12 }}
          className="-right-16 bottom-[4%] scale-75 lg:-right-8 lg:scale-90 xl:right-[11%] xl:scale-100"
        >
          <StatementMock {...demoStatement} />
        </Pinned>
        <Pinned side="right" tilt={10} order={5} className="top-[46%] -right-4 hidden lg:block xl:right-4">
          <StickyNote color="green" className="w-32 p-3 text-[11px] leading-snug font-semibold">
            {heroNotes.output}
          </StickyNote>
        </Pinned>

        {/* multiplayer cursors - arrive last, after the paperwork has landed */}
        <Pinned
          side="left"
          tilt={0}
          order={7}
          drift={{ x: 18, y: 12, duration: 8 }}
          className="top-[30%] left-[16%] hidden xl:block"
        >
          <CollabCursor label="Maya · Reviewer" color="yellow" />
        </Pinned>
        <Pinned
          side="right"
          tilt={0}
          order={8}
          drift={{ x: -14, y: -10, duration: 9 }}
          className="top-[61%] right-[3%] hidden xl:block"
        >
          <CollabCursor label="Leo · Owner" color="ink" />
        </Pinned>
      </div>

      {/* Mobile: a small tilted pile peeking up from the bottom of the hero. */}
      <div className="absolute inset-x-0 bottom-0 h-56 mask-[linear-gradient(to_bottom,transparent,black_35%)] md:hidden">
        <Pinned side="left" tilt={-10} order={0} className="-bottom-24 left-[-6%] scale-90">
          <InvoiceMock {...demoInvoice} className="rotate-0" />
        </Pinned>
        <Pinned side="right" tilt={8} order={1} className="right-[-8%] -bottom-28 scale-90">
          <StatementMock {...demoStatement} />
        </Pinned>
        <Pinned side="left" tilt={3} order={2} className="-bottom-20 left-[34%] scale-90">
          <ReceiptMock {...demoReceipt} />
        </Pinned>
      </div>

      {/* Fade into the white section below. */}
      <div className="absolute inset-x-0 bottom-0 h-24 bg-linear-to-b from-transparent to-paper" />
    </div>
  );
}
