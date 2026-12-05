import { createHash, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sampleDocumentHtml } from "@/lib/demo/invoice-html";
import { demoSamples, resolveDocument } from "@/lib/demo/samples";
import type { JobPayload } from "@/lib/queue";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Demo organizations (ADR-028), worker side:
 * - `demo-seed`: renders the sample documents to PDF, stores them like uploads and queues them for the normal
 *   pipeline (which reads them with the demo model, see worker/index.ts).
 * - `demo-cleanup` (scheduled): lib/demo/cleanup.ts.
 * Every query is filtered by the organization id.
 */

type Db = SupabaseClient<Database>;
type Log = (message: string, meta: Record<string, unknown>) => void;

/** Whether documents of this organization are read by the demo model. */
export async function isDemoOrganization(db: Db, orgId: string): Promise<boolean> {
  const { data, error } = await db
    .from("organizations")
    .select("demo_expires_at")
    .eq("id", orgId)
    .maybeSingle();
  if (error) throw error;
  return !!data?.demo_expires_at;
}

export interface DemoSeedDeps {
  db: Db;
  renderHtml: (html: string) => Promise<Uint8Array>;
  enqueueDocument: (payload: { orgId: string; documentId: string }) => Promise<unknown>;
  today?: Date;
  log?: Log;
}

export async function seedDemoDocuments(
  { orgId, kind }: JobPayload<"demo-seed">,
  { db, renderHtml, enqueueDocument, today = new Date(), log = () => undefined }: DemoSeedDeps,
) {
  const org = await db
    .from("organizations")
    .select("id, demo_expires_at, created_by")
    .eq("id", orgId)
    .maybeSingle();
  if (org.error) throw org.error;
  if (!org.data?.demo_expires_at) {
    log("not a demo organization; skipping", { orgId });
    return { added: 0 };
  }

  // Retries skip what an earlier attempt already stored.
  const existing = await db.from("documents").select("file_name").eq("org_id", orgId);
  if (existing.error) throw existing.error;
  const have = new Set(existing.data.map((d) => d.file_name));

  let added = 0;
  for (const sample of demoSamples(kind).documents) {
    const fileName = `${sample.documentType}-${sample.number.toLowerCase()}.pdf`;
    if (have.has(fileName)) continue;

    const bytes = await renderHtml(sampleDocumentHtml(kind, resolveDocument(sample, today)));
    const id = randomUUID();
    const path = `${orgId}/documents/${id}/${fileName}`;
    const upload = await db.storage
      .from("documents")
      .upload(path, bytes, { contentType: "application/pdf", upsert: false });
    if (upload.error) throw upload.error;

    const doc = await db.from("documents").insert({
      id,
      org_id: orgId,
      uploaded_by: org.data.created_by,
      storage_path: path,
      file_name: fileName,
      mime_type: "application/pdf",
      size_bytes: bytes.byteLength,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      status: "queued",
    });
    if (doc.error) {
      await db.storage.from("documents").remove([path]);
      throw doc.error;
    }
    await enqueueDocument({ orgId, documentId: id });
    added++;
  }
  log("demo documents added", { orgId, added });
  return { added };
}
