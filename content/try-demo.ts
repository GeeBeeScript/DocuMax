import { DEMO_MAX_DOCUMENTS, DEMO_TTL_HOURS } from "@/lib/demo/config";
import type { DemoKind } from "@/lib/demo/samples";

/** Copy for "Try the demo" (ADR-028): the /demo page, the in-app banner and the guard messages. */

export const tryDemoCopy = {
  page: {
    eyebrow: "No sign-up needed",
    title: "Try DocuMax with sample paperwork",
    description: `Get your own private workspace filled with realistic invoices, receipts and costs. Review what the AI read, split a bill, generate a statement PDF — everything works. It's deleted after ${DEMO_TTL_HOURS} hours.`,
    choose: "Pick the workspace that fits you:",
    options: [
      {
        kind: "property",
        title: "Property manager",
        description: "Three properties, a month of supplier invoices and owner statements.",
        button: "Open the property demo",
      },
      {
        kind: "job",
        title: "Contractor",
        description: "Three jobs with materials, rentals and subcontractor bills — ready for job costing.",
        button: "Open the contractor demo",
      },
    ] satisfies { kind: DemoKind; title: string; description: string; button: string }[],
    notes: [
      "Sample data only — nothing you do here is emailed or charged.",
      `You can upload a few files of your own (up to ${DEMO_MAX_DOCUMENTS} documents in total); they're read by a demo reader, not an AI service, and deleted with the workspace.`,
      "Invites and billing are turned off in the demo.",
    ],
    errors: {
      limited: "You've started several demos in a short time. Please wait a while and try again.",
      busy: "The demo is very popular right now. Please try again in a few minutes — or sign up free.",
      failed: "We couldn't set up your demo. Please try again.",
    },
  },
  banner: {
    label: "Demo workspace",
    text: (hours: number) =>
      hours <= 1
        ? "Sample data — this workspace is deleted within the hour."
        : `Sample data — this workspace is deleted in about ${hours} hours.`,
    cta: "Create your free account",
  },
  billingDisabled: "Billing is turned off in the demo. Create a free account to choose a plan.",
} as const;

export type DemoErrorCode = keyof typeof tryDemoCopy.page.errors;
