import { describe, expect, it } from "vitest";
import { sumCents } from "@/lib/calc/money";
import {
  addDays,
  demoSamples,
  findSampleDocument,
  historyDate,
  ratePercent,
  resolveDocument,
  sampleIssueDate,
  type DemoKind,
} from "./samples";

const KINDS: DemoKind[] = ["property", "job"];
const day = (iso: string) => new Date(`${iso}T12:00:00Z`);

describe("demo samples", () => {
  it.each(KINDS)("%s set: unique ids, valid entity references, every review profile present", (kind) => {
    const set = demoSamples(kind);
    expect(new Set(set.entities.map((e) => e.code)).size).toBe(set.entities.length);
    for (const d of set.documents) {
      expect(findSampleDocument(d.id)).toBe(d);
      if (d.entity !== null) expect(set.entities[d.entity]).toBeDefined();
    }
    for (const h of set.history) expect(set.entities[h.entity]).toBeDefined();
    expect(new Set(set.documents.map((d) => d.profile))).toEqual(
      new Set(["clean", "low_confidence", "total_mismatch", "no_entity"]),
    );
  });

  it("resolves figures in integer cents; only total_mismatch prints a wrong total", () => {
    for (const kind of KINDS) {
      for (const sample of demoSamples(kind).documents) {
        const doc = resolveDocument(sample, day("2026-12-05"));
        expect(doc.subtotal).toBe(sumCents(doc.lines.map((l) => l.amount)));
        const correct = sumCents([doc.subtotal, doc.tax]);
        expect(doc.printedTotal - correct).toBe(sample.profile === "total_mismatch" ? 1000 : 0);
        for (const l of doc.lines) expect(Number.isInteger(l.amount)).toBe(true);
      }
    }
    // 1 × 420.00 + 3.5 × 160.00 + 4 × 46.12 = 1164.48; tax 8.25 % = 96.07
    const p1 = resolveDocument(findSampleDocument("P1")!, day("2026-12-05"));
    expect(p1.subtotal).toBe(116448);
    expect(p1.tax).toBe(9607);
  });

  it("keeps issue dates inside the current month and history in the last three months", () => {
    expect(sampleIssueDate(day("2026-12-05"), 2)).toBe("2026-12-03");
    expect(sampleIssueDate(day("2026-12-01"), 4)).toBe("2026-12-01");
    expect(historyDate(day("2026-12-05"), 0, 20)).toBe("2026-12-05");
    expect(historyDate(day("2026-12-05"), 1, 31)).toBe("2026-11-30");
    expect(historyDate(day("2026-01-10"), 2, 15)).toBe("2025-11-15");
    expect(addDays("2026-12-20", 30)).toBe("2027-01-19");
  });

  it("formats tax rates without floating point", () => {
    expect(ratePercent(825)).toBe("8.25");
    expect(ratePercent(0)).toBe("0.00");
    expect(ratePercent(1250)).toBe("12.50");
  });
});
