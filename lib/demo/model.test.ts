import { describe, expect, it } from "vitest";
import { InvoiceExtraction } from "@/lib/ai/extraction-schema";
import { sampleDocumentHtml } from "./invoice-html";
import { demoExtraction } from "./model";
import { demoSamples, resolveDocument, type DemoKind } from "./samples";

/** Roughly what the PDF's text layer gives the pipeline. */
const textOf = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, "")
    .replace(/<br>|<\/(p|tr|h1|h2|div)>/g, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ");

const today = new Date("2026-12-05T12:00:00Z");

describe("demo extraction model", () => {
  it.each<DemoKind>(["property", "job"])("reads every %s sample exactly as printed", (kind) => {
    for (const sample of demoSamples(kind).documents) {
      const doc = resolveDocument(sample, today);
      const result = InvoiceExtraction.parse(demoExtraction(textOf(sampleDocumentHtml(kind, doc))));
      expect(result.invoiceNumber.value).toBe(sample.number);
      expect(result.supplier.name.value).toBe(sample.supplier.name);
      expect(result.issueDate.value).toBe(doc.issueDate);
      expect(result.dueDate.value).toBe(doc.dueDate);
      expect(result.lineItems).toHaveLength(sample.lines.length);
      // The printed total, even when it's wrong - validation is what catches it.
      expect(result.total.value).toMatch(/^\d+\.\d{2}$/);
      expect(result.entityHint.value === null).toBe(sample.entity === null);
      const lowest = Math.min(result.supplier.name.confidence, result.total.confidence);
      expect(lowest < 0.85).toBe(sample.profile === "low_confidence");
    }
  });

  it("falls back to the heuristic reader for anything else (always reviewed)", () => {
    const result = demoExtraction("Acme Supplies\nInvoice INV-77 2026-12-01\nTotal 120.00");
    expect(result.supplier.name.value).toBe("Acme Supplies");
    expect(result.total.confidence).toBeLessThan(0.85);
  });
});
