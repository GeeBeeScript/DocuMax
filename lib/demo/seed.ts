import type { SupabaseClient } from "@supabase/supabase-js";
import { applyRateBp, cents, sumCents } from "@/lib/calc/money";
import type { Database } from "@/lib/supabase/database.types";
import { demoSamples, historyDate, ratePercent, type DemoKind } from "./samples";

/**
 * Fills a new demo organization with entities and already-approved history (ADR-028). Runs with the service-role
 * client (web app, right after the organization is created); every write carries the organization's id. The
 * sample documents are added afterwards by the worker (`demo-seed` job), because they need PDF rendering.
 */

type Db = SupabaseClient<Database>;

const HISTORY_LINE: Partial<Record<string, string>> = {
  repairs_maintenance: "Repair work",
  cleaning: "Cleaning service",
  landscaping: "Grounds maintenance",
  materials: "Materials",
  labor_subcontract: "Subcontracted labor",
  equipment_rental: "Equipment rental",
};

export async function seedDemoOrganization(db: Db, orgId: string, kind: DemoKind, today = new Date()) {
  const set = demoSamples(kind);

  // Clean documents are approved automatically, as an organization that trusts its high-confidence reads would.
  const org = await db.from("organizations").update({ auto_approve: true }).eq("id", orgId);
  if (org.error) throw org.error;

  const entities = await db
    .from("entities")
    .insert(
      set.entities.map((e) => ({
        org_id: orgId,
        kind,
        name: e.name,
        code: e.code,
        address: e.address,
        client_name: e.clientName,
      })),
    )
    .select("id, code");
  if (entities.error) throw entities.error;
  const entityId = (index: number) => {
    const row = entities.data.find((r) => r.code === set.entities[index]!.code);
    if (!row) throw new Error(`demo entity ${index} missing`);
    return row.id;
  };

  const approvedAt = today.toISOString();
  const records = await db
    .from("records")
    .insert(
      set.history.map((h) => {
        const subtotal = cents(h.subtotalCents);
        const tax = applyRateBp(subtotal, h.taxRateBp);
        return {
          org_id: orgId,
          entity_id: entityId(h.entity),
          document_type: "invoice" as const,
          supplier_name: h.supplier,
          invoice_number: h.number,
          issue_date: historyDate(today, h.monthsAgo, h.day),
          currency: "USD",
          subtotal_cents: subtotal,
          tax_cents: tax,
          tax_rate: h.taxRateBp ? Number(ratePercent(h.taxRateBp)) : 0,
          total_cents: sumCents([subtotal, tax]),
          category: h.category,
          status: "approved" as const,
          min_confidence: 1,
          approved_at: approvedAt,
        };
      }),
    )
    .select("id, invoice_number, subtotal_cents, category");
  if (records.error) throw records.error;

  const lines = await db.from("line_items").insert(
    records.data.map((r) => ({
      org_id: orgId,
      record_id: r.id,
      position: 1,
      description: HISTORY_LINE[r.category ?? ""] ?? "Services",
      quantity: 1,
      unit_price_cents: r.subtotal_cents,
      amount_cents: r.subtotal_cents,
      category: r.category,
      confidence: 1,
    })),
  );
  if (lines.error) throw lines.error;

  return { entities: entities.data.length, records: records.data.length };
}
