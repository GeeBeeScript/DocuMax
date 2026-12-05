import type { LanguageModel } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import type { ModelExtractionOutput } from "@/lib/ai/extraction-schema";
import { documentText, heuristicExtraction } from "@/lib/ai/dev-model";
import {
  demoSamples,
  findSampleDocument,
  money,
  ratePercent,
  resolveDocument,
  type DemoKind,
} from "./samples";

/**
 * The extraction model for demo organizations (ADR-028): no AI provider is called, so visitors cost nothing and
 * their files never leave our infrastructure. Sample documents (recognised by their "DocuMax demo sample …" marker)
 * come back exactly as printed with realistic confidences; anything a visitor uploads goes through the heuristic
 * dev extractor (confidence 0.6 → always reviewed). Like the real model it only reports printed values — totals
 * are checked by lib/validation.
 */

const HIGH = 0.97;

export function demoExtraction(text: string): ModelExtractionOutput {
  const id = text.match(/DocuMax demo sample ([PJ]\d+)/)?.[1];
  const sample = id ? findSampleDocument(id) : null;
  if (!sample) return heuristicExtraction(text) as ModelExtractionOutput;

  const kind: DemoKind = sample.id.startsWith("P") ? "property" : "job";
  const entity = sample.entity === null ? null : demoSamples(kind).entities[sample.entity];
  const figures = resolveDocument(sample, new Date());
  const issueDate = text.match(/Issue date (\d{4}-\d{2}-\d{2})/)?.[1] ?? figures.issueDate;
  const dueDate = text.match(/Due (\d{4}-\d{2}-\d{2})/)?.[1] ?? null;
  const low = sample.profile === "low_confidence";
  const f = <T>(value: T | null, confidence = HIGH) => ({
    value,
    confidence: value === null ? 0.9 : confidence,
  });

  return {
    documentType: f(sample.documentType),
    supplier: {
      name: f(sample.supplier.name, low ? 0.55 : 0.98),
      taxId: f(sample.supplier.taxId),
      address: f(sample.supplier.address, 0.9),
    },
    invoiceNumber: f(sample.number),
    issueDate: f(issueDate),
    dueDate: f(dueDate),
    currency: f("USD", 0.99),
    subtotal: f(money(figures.subtotal)),
    tax: { amount: f(money(figures.tax)), rate: f(ratePercent(sample.taxRateBp)) },
    total: f(money(figures.printedTotal), low ? 0.7 : 0.98),
    category: f(sample.category, 0.9),
    entityHint: f(entity ? entity.name : null),
    lineItems: figures.lines.map((l) => ({
      description: f(l.description),
      quantity: f(l.quantity),
      unitPrice: f(money(l.unit)),
      amount: f(money(l.amount)),
      category: f(sample.category, 0.9),
    })),
  };
}

export const DEMO_MODEL_INFO = { provider: "demo", model: "demo-sample-reader" } as const;

export function createDemoExtractionModel(): LanguageModel {
  return new MockLanguageModelV4({
    provider: DEMO_MODEL_INFO.provider,
    modelId: DEMO_MODEL_INFO.model,
    doGenerate: async ({ prompt }) => ({
      content: [{ type: "text", text: JSON.stringify(demoExtraction(documentText(prompt))) }],
      finishReason: { unified: "stop", raw: "stop" },
      usage: {
        inputTokens: { total: 0, noCache: 0, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 0, text: 0, reasoning: 0 },
      },
      warnings: [],
    }),
  });
}
