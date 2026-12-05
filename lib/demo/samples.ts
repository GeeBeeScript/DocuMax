import type { Category } from "@/lib/ai/extraction-schema";
import { applyRateBp, cents, centsToDecimal, multiplyCents, sumCents, type Cents } from "@/lib/calc/money";

/**
 * Sample data for demo organizations (ADR-028). Everything is fictional. Amounts are integer cents and all totals
 * are computed here with lib/calc — the demo extraction model only reports what the sample PDF prints.
 *
 * - `entities`: properties or jobs.
 * - `documents`: rendered to PDF by the worker and run through the real pipeline. Each has a profile that decides
 *   how it lands: `clean` → auto-approved, the others → review queue with a specific issue.
 * - `history`: already-approved costs over the last three months, so dashboards and statements have data at once.
 */

export type DemoKind = "property" | "job";
export type DemoProfile = "clean" | "low_confidence" | "total_mismatch" | "no_entity";

export interface SampleEntity {
  name: string;
  code: string;
  address: string;
  clientName: string | null;
}

export interface SampleSupplier {
  name: string;
  taxId: string | null;
  address: string;
}

interface SampleLine {
  description: string;
  quantity: string;
  unitCents: number;
}

export interface SampleDocument {
  /** Printed on the PDF ("DocuMax demo sample P1") so the demo model can recognise it. */
  id: string;
  supplier: SampleSupplier;
  documentType: "invoice" | "receipt";
  number: string;
  daysAgo: number;
  dueInDays: number | null;
  /** Index into `entities`; null = no "Bill to" line. */
  entity: number | null;
  category: Category;
  lines: SampleLine[];
  taxRateBp: number;
  profile: DemoProfile;
}

export interface SampleHistory {
  entity: number;
  supplier: string;
  number: string;
  category: Category;
  monthsAgo: 0 | 1 | 2;
  day: number;
  subtotalCents: number;
  taxRateBp: number;
}

export interface DemoSampleSet {
  orgName: string;
  entities: SampleEntity[];
  documents: SampleDocument[];
  history: SampleHistory[];
}

const suppliers = {
  plumbing: {
    name: "Brightline Plumbing Co.",
    taxId: "47-2291034",
    address: "410 Canal Street, Springfield",
  },
  electric: {
    name: "Voltwise Electrical Ltd.",
    taxId: "52-8810447",
    address: "88 Foundry Road, Springfield",
  },
  landscaping: { name: "Greenway Landscaping", taxId: "61-3302918", address: "5 Orchard Lane, Maple Falls" },
  cleaning: { name: "Sparkle & Shine Cleaning", taxId: null, address: "220 Market Street, Springfield" },
  hardware: { name: "Hardware Depot #118", taxId: null, address: "1400 Bayview Avenue, Springfield" },
  lumber: { name: "Northwood Lumber Supply", taxId: "39-7720561", address: "17 Mill Road, Cedar Grove" },
  roofing: { name: "Summit Roofing Partners", taxId: "44-1938402", address: "903 Ridge Avenue, Springfield" },
  rental: { name: "ProLift Equipment Rental", taxId: "58-6604215", address: "61 Depot Street, Springfield" },
} satisfies Record<string, SampleSupplier>;

const propertySet: DemoSampleSet = {
  orgName: "Harbor & Pine Properties",
  entities: [
    { name: "12 Elm Street", code: "ELM-12", address: "12 Elm Street, Springfield", clientName: null },
    {
      name: "Harbor View Apartments",
      code: "HBR-48",
      address: "48 Harbor Road, Springfield",
      clientName: null,
    },
    { name: "7 Pine Court", code: "PINE-7", address: "7 Pine Court, Maple Falls", clientName: null },
  ],
  documents: [
    {
      id: "P1",
      supplier: suppliers.plumbing,
      documentType: "invoice",
      number: "INV-4021",
      daysAgo: 2,
      dueInDays: 30,
      entity: 0,
      category: "repairs_maintenance",
      lines: [
        { description: "Replace water heater valve", quantity: "1", unitCents: 42000 },
        { description: "Labor (hours)", quantity: "3.5", unitCents: 16000 },
        { description: "Copper fittings", quantity: "4", unitCents: 4612 },
      ],
      taxRateBp: 825,
      profile: "clean",
    },
    {
      id: "P2",
      supplier: suppliers.landscaping,
      documentType: "invoice",
      number: "GW-1187",
      daysAgo: 4,
      dueInDays: 14,
      entity: 2,
      category: "landscaping",
      lines: [
        { description: "Monthly lawn and hedge service", quantity: "1", unitCents: 38500 },
        { description: "Leaf removal", quantity: "2", unitCents: 9500 },
      ],
      taxRateBp: 0,
      profile: "clean",
    },
    {
      id: "P3",
      supplier: suppliers.electric,
      documentType: "invoice",
      number: "VW-20931",
      daysAgo: 1,
      dueInDays: 30,
      entity: 1,
      category: "repairs_maintenance",
      lines: [
        { description: "Stairwell lighting repair", quantity: "1", unitCents: 28000 },
        { description: "LED fixtures", quantity: "6", unitCents: 3450 },
      ],
      taxRateBp: 825,
      profile: "total_mismatch",
    },
    {
      id: "P4",
      supplier: suppliers.cleaning,
      documentType: "invoice",
      number: "SS-0442",
      daysAgo: 3,
      dueInDays: 15,
      entity: 1,
      category: "cleaning",
      lines: [{ description: "Common area deep clean", quantity: "1", unitCents: 54000 }],
      taxRateBp: 0,
      profile: "low_confidence",
    },
    {
      id: "P5",
      supplier: suppliers.hardware,
      documentType: "receipt",
      number: "88213",
      daysAgo: 0,
      dueInDays: null,
      entity: null,
      category: "materials",
      lines: [
        { description: "PVC elbow 2 in", quantity: "4", unitCents: 305 },
        { description: "Teflon tape", quantity: "2", unitCents: 399 },
        { description: "Smoke detector", quantity: "3", unitCents: 2499 },
      ],
      taxRateBp: 825,
      profile: "no_entity",
    },
  ],
  history: [
    {
      entity: 0,
      supplier: suppliers.plumbing.name,
      number: "INV-3954",
      category: "repairs_maintenance",
      monthsAgo: 2,
      day: 6,
      subtotalCents: 31500,
      taxRateBp: 825,
    },
    {
      entity: 0,
      supplier: suppliers.cleaning.name,
      number: "SS-0391",
      category: "cleaning",
      monthsAgo: 1,
      day: 12,
      subtotalCents: 22000,
      taxRateBp: 0,
    },
    {
      entity: 0,
      supplier: suppliers.electric.name,
      number: "VW-20412",
      category: "repairs_maintenance",
      monthsAgo: 0,
      day: 2,
      subtotalCents: 18900,
      taxRateBp: 825,
    },
    {
      entity: 1,
      supplier: suppliers.cleaning.name,
      number: "SS-0388",
      category: "cleaning",
      monthsAgo: 2,
      day: 9,
      subtotalCents: 54000,
      taxRateBp: 0,
    },
    {
      entity: 1,
      supplier: suppliers.electric.name,
      number: "VW-20377",
      category: "repairs_maintenance",
      monthsAgo: 1,
      day: 3,
      subtotalCents: 96000,
      taxRateBp: 825,
    },
    {
      entity: 1,
      supplier: suppliers.landscaping.name,
      number: "GW-1102",
      category: "landscaping",
      monthsAgo: 1,
      day: 20,
      subtotalCents: 38500,
      taxRateBp: 0,
    },
    {
      entity: 1,
      supplier: suppliers.cleaning.name,
      number: "SS-0430",
      category: "cleaning",
      monthsAgo: 0,
      day: 1,
      subtotalCents: 54000,
      taxRateBp: 0,
    },
    {
      entity: 2,
      supplier: suppliers.landscaping.name,
      number: "GW-1015",
      category: "landscaping",
      monthsAgo: 2,
      day: 15,
      subtotalCents: 38500,
      taxRateBp: 0,
    },
    {
      entity: 2,
      supplier: suppliers.plumbing.name,
      number: "INV-3990",
      category: "repairs_maintenance",
      monthsAgo: 1,
      day: 25,
      subtotalCents: 72500,
      taxRateBp: 825,
    },
  ],
};

const jobSet: DemoSampleSet = {
  orgName: "Brightline Home Services",
  entities: [
    {
      name: "Kitchen remodel",
      code: "J-1042",
      address: "31 Willow Way, Springfield",
      clientName: "Maria Alvarez",
    },
    {
      name: "Bathroom refit",
      code: "J-1043",
      address: "9 Lakeside Drive, Maple Falls",
      clientName: "David Chen",
    },
    {
      name: "Roof repair",
      code: "J-1044",
      address: "142 Ridge Avenue, Springfield",
      clientName: "Ada Okafor",
    },
  ],
  documents: [
    {
      id: "J1",
      supplier: suppliers.lumber,
      documentType: "invoice",
      number: "NW-55810",
      daysAgo: 2,
      dueInDays: 30,
      entity: 0,
      category: "materials",
      lines: [
        { description: "Oak cabinet panels", quantity: "8", unitCents: 8950 },
        { description: "Birch plywood 3/4 in", quantity: "6", unitCents: 6475 },
        { description: "Delivery", quantity: "1", unitCents: 7500 },
      ],
      taxRateBp: 825,
      profile: "clean",
    },
    {
      id: "J2",
      supplier: suppliers.rental,
      documentType: "invoice",
      number: "PL-7731",
      daysAgo: 5,
      dueInDays: 14,
      entity: 2,
      category: "equipment_rental",
      lines: [
        { description: "Scaffold tower rental (days)", quantity: "4", unitCents: 8500 },
        { description: "Safety harness rental (days)", quantity: "4", unitCents: 1500 },
      ],
      taxRateBp: 825,
      profile: "clean",
    },
    {
      id: "J3",
      supplier: suppliers.plumbing,
      documentType: "invoice",
      number: "INV-4033",
      daysAgo: 1,
      dueInDays: 30,
      entity: 1,
      category: "labor_subcontract",
      lines: [
        { description: "Rough-in plumbing (hours)", quantity: "6", unitCents: 9500 },
        { description: "Shower valve", quantity: "1", unitCents: 18900 },
      ],
      taxRateBp: 825,
      profile: "total_mismatch",
    },
    {
      id: "J4",
      supplier: suppliers.roofing,
      documentType: "invoice",
      number: "SR-2208",
      daysAgo: 3,
      dueInDays: 21,
      entity: 2,
      category: "labor_subcontract",
      lines: [{ description: "Shingle replacement (squares)", quantity: "3", unitCents: 42000 }],
      taxRateBp: 0,
      profile: "low_confidence",
    },
    {
      id: "J5",
      supplier: suppliers.hardware,
      documentType: "receipt",
      number: "88377",
      daysAgo: 0,
      dueInDays: null,
      entity: null,
      category: "materials",
      lines: [
        { description: "Wood screws box", quantity: "3", unitCents: 899 },
        { description: "Construction adhesive", quantity: "4", unitCents: 649 },
        { description: "Sanding discs pack", quantity: "2", unitCents: 1299 },
      ],
      taxRateBp: 825,
      profile: "no_entity",
    },
  ],
  history: [
    {
      entity: 0,
      supplier: suppliers.lumber.name,
      number: "NW-55102",
      category: "materials",
      monthsAgo: 1,
      day: 8,
      subtotalCents: 184000,
      taxRateBp: 825,
    },
    {
      entity: 0,
      supplier: suppliers.electric.name,
      number: "VW-20488",
      category: "labor_subcontract",
      monthsAgo: 0,
      day: 2,
      subtotalCents: 64000,
      taxRateBp: 825,
    },
    {
      entity: 0,
      supplier: suppliers.hardware.name,
      number: "88021",
      category: "materials",
      monthsAgo: 1,
      day: 19,
      subtotalCents: 12850,
      taxRateBp: 825,
    },
    {
      entity: 1,
      supplier: suppliers.plumbing.name,
      number: "INV-3977",
      category: "labor_subcontract",
      monthsAgo: 2,
      day: 14,
      subtotalCents: 47500,
      taxRateBp: 825,
    },
    {
      entity: 1,
      supplier: suppliers.lumber.name,
      number: "NW-55240",
      category: "materials",
      monthsAgo: 1,
      day: 22,
      subtotalCents: 39900,
      taxRateBp: 825,
    },
    {
      entity: 2,
      supplier: suppliers.roofing.name,
      number: "SR-2150",
      category: "labor_subcontract",
      monthsAgo: 2,
      day: 5,
      subtotalCents: 126000,
      taxRateBp: 0,
    },
    {
      entity: 2,
      supplier: suppliers.rental.name,
      number: "PL-7640",
      category: "equipment_rental",
      monthsAgo: 1,
      day: 11,
      subtotalCents: 34000,
      taxRateBp: 825,
    },
    {
      entity: 2,
      supplier: suppliers.hardware.name,
      number: "88190",
      category: "materials",
      monthsAgo: 0,
      day: 1,
      subtotalCents: 8640,
      taxRateBp: 825,
    },
  ],
};

export function demoSamples(kind: DemoKind): DemoSampleSet {
  return kind === "property" ? propertySet : jobSet;
}

/** All documents of both kinds, by printed id (used by the demo extraction model). */
export function findSampleDocument(id: string): SampleDocument | null {
  return [...propertySet.documents, ...jobSet.documents].find((d) => d.id === id) ?? null;
}

// --- Dates (UTC, ISO yyyy-mm-dd) ----------------------------------------------------------------------------

const iso = (d: Date) => d.toISOString().slice(0, 10);
const utcDate = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));
const daysInMonth = (y: number, m: number) => utcDate(y, m + 1, 0).getUTCDate();

/** `daysAgo` before `today`, but never before the 1st of today's month (so it lands in the current period). */
export function sampleIssueDate(today: Date, daysAgo: number): string {
  const first = utcDate(today.getUTCFullYear(), today.getUTCMonth(), 1);
  const date = utcDate(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - daysAgo);
  return iso(date < first ? first : date);
}

export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number) as [number, number, number];
  return iso(utcDate(y, m - 1, d + days));
}

/** Day `day` of the month `monthsAgo` before today's; in the current month never later than today. */
export function historyDate(today: Date, monthsAgo: number, day: number): string {
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth() - monthsAgo;
  const target = utcDate(y, m, 1);
  const max =
    monthsAgo === 0 ? today.getUTCDate() : daysInMonth(target.getUTCFullYear(), target.getUTCMonth());
  return iso(utcDate(target.getUTCFullYear(), target.getUTCMonth(), Math.min(day, max)));
}

// --- Resolved figures -----------------------------------------------------------------------------------------

export interface ResolvedLine {
  description: string;
  quantity: string;
  unit: Cents;
  amount: Cents;
}

export interface ResolvedDocument {
  sample: SampleDocument;
  issueDate: string;
  dueDate: string | null;
  lines: ResolvedLine[];
  subtotal: Cents;
  tax: Cents;
  /** What the PDF prints as the total — deliberately off by $10.00 for the `total_mismatch` profile. */
  printedTotal: Cents;
}

/** The documents' figures for a given day (dates relative to `today`). */
export function resolveDocument(sample: SampleDocument, today: Date): ResolvedDocument {
  const lines = sample.lines.map((l) => {
    const unit = cents(l.unitCents);
    const amount = multiplyCents(unit, l.quantity);
    if (amount === null) throw new Error(`bad quantity in sample ${sample.id}`);
    return { description: l.description, quantity: l.quantity, unit, amount };
  });
  const subtotal = sumCents(lines.map((l) => l.amount));
  const tax = applyRateBp(subtotal, sample.taxRateBp);
  const total = sumCents([subtotal, tax]);
  const issueDate = sampleIssueDate(today, sample.daysAgo);
  return {
    sample,
    issueDate,
    dueDate: sample.dueInDays === null ? null : addDays(issueDate, sample.dueInDays),
    lines,
    subtotal,
    tax,
    printedTotal: sample.profile === "total_mismatch" ? sumCents([total, cents(1000)]) : total,
  };
}

export const money = (value: Cents) => centsToDecimal(value);

/** Tax rate as printed, e.g. 825 bp → "8.25". */
export const ratePercent = (bp: number) => `${Math.trunc(bp / 100)}.${String(bp % 100).padStart(2, "0")}`;
