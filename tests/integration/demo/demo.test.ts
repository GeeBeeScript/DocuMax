import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { tryDemoCopy } from "@/content/try-demo";
import { isDemoEmail } from "@/lib/demo/config";
import { demoSamples } from "@/lib/demo/samples";
import { adminClient, anonClient, cleanup, createOrg, createUser, type TestUser } from "../helpers";
import { actAs, enqueued, Redirect, resetEnqueued } from "../next-mocks";

// The per-IP limit reads request headers, which don't exist here; it's unit-tested on its own.
vi.mock("@/lib/security/rate-limit.server", () => ({ allow: async () => true }));

const { startDemo } = await import("@/lib/demo/start");
const { cleanupDemos } = await import("@/lib/demo/cleanup");
const { leaveDemo } = await import("@/features/demo/actions");
const { startCheckout } = await import("@/features/billing/actions");
const { seedDemoDocuments } = await import("../../../worker/processors/demo");

const admin = adminClient();
const pdf = new TextEncoder().encode("%PDF-1.4 demo");

interface Demo {
  client: ReturnType<typeof anonClient>;
  userId: string;
  orgId: string;
}

async function newDemo(kind: "property" | "job" = "property"): Promise<Demo> {
  const client = anonClient();
  actAs({ client });
  resetEnqueued();
  expect(await startDemo(kind)).toEqual({ path: "/app" });
  const { data } = await client.auth.getUser();
  const userId = data.user!.id;
  const membership = await admin.from("memberships").select("org_id").eq("user_id", userId).single();
  return { client, userId, orgId: membership.data!.org_id };
}

let regular: TestUser;
let regularOrgId: string;
const demos: Demo[] = [];

beforeAll(async () => {
  regular = await createUser("demo-regular");
  regularOrgId = (await createOrg(regular, "Regular Org")).id;
});
afterAll(async () => {
  for (const d of demos) {
    await admin.from("organizations").delete().eq("id", d.orgId);
    await admin.auth.admin.deleteUser(d.userId).catch(() => undefined);
  }
  await cleanup([regularOrgId], [regular]);
});

describe("startDemo", () => {
  it("creates a signed-in demo user and an expiring organization with sample data", async () => {
    const demo = await newDemo("job");
    demos.push(demo);

    const user = await admin.auth.admin.getUserById(demo.userId);
    expect(isDemoEmail(user.data.user?.email)).toBe(true);

    const org = await admin.from("organizations").select("*").eq("id", demo.orgId).single();
    expect(org.data!.entity_kind).toBe("job");
    expect(org.data!.auto_approve).toBe(true);
    const hoursLeft = (new Date(org.data!.demo_expires_at!).getTime() - Date.now()) / 3_600_000;
    expect(hoursLeft).toBeGreaterThan(23);
    expect(hoursLeft).toBeLessThanOrEqual(24);

    const set = demoSamples("job");
    const entities = await demo.client.from("entities").select("name").eq("org_id", demo.orgId);
    expect(entities.data!.map((e) => e.name).sort()).toEqual(set.entities.map((e) => e.name).sort());
    const records = await demo.client.from("records").select("status").eq("org_id", demo.orgId);
    expect(records.data).toHaveLength(set.history.length);
    expect(records.data!.every((r) => r.status === "approved")).toBe(true);

    expect(enqueued()).toEqual([
      { queue: "demo-seed", payload: { orgId: demo.orgId, kind: "job" }, jobId: `demo-seed-${demo.orgId}` },
    ]);
  });

  it("leaves an existing session alone", async () => {
    actAs(regular);
    resetEnqueued();
    const before = await admin.from("organizations").select("id", { count: "exact", head: true });
    expect(await startDemo("property")).toEqual({ path: "/app" });
    const after = await admin.from("organizations").select("id", { count: "exact", head: true });
    expect(after.count).toBe(before.count);
    expect(enqueued()).toEqual([]);
  });
});

describe("demo guard rails (database)", () => {
  let demo: Demo;
  beforeAll(async () => {
    demo = await newDemo("property");
    demos.push(demo);
  });

  it("the owner can neither extend nor clear the expiry, nor mark a regular org as demo", async () => {
    const extend = await demo.client
      .from("organizations")
      .update({ demo_expires_at: new Date(Date.now() + 365 * 86_400_000).toISOString() })
      .eq("id", demo.orgId);
    expect(extend.error?.code).toBe("42501");
    const clear = await demo.client
      .from("organizations")
      .update({ demo_expires_at: null })
      .eq("id", demo.orgId);
    expect(clear.error?.code).toBe("42501");
    const mark = await regular.client
      .from("organizations")
      .update({ demo_expires_at: new Date().toISOString() })
      .eq("id", regularOrgId);
    expect(mark.error?.code).toBe("42501");
    // Other settings still work.
    const rename = await demo.client
      .from("organizations")
      .update({ name: "Renamed demo" })
      .eq("id", demo.orgId);
    expect(rename.error).toBeNull();
  });

  it("blocks invites", async () => {
    const invite = await demo.client.from("invites").insert({
      org_id: demo.orgId,
      email: "friend@example.com",
      role: "member",
      token_hash: randomUUID().replace(/-/g, "").padEnd(64, "0"),
      invited_by: demo.userId,
    });
    expect(invite.error?.code).toBe("23514");
    expect(invite.error?.message).toMatch(/turned off in the demo/);
  });

  it("caps documents at 12 and files at 10 MB", async () => {
    const upload = (size: number) => {
      const id = randomUUID();
      return demo.client.rpc("create_document_upload", {
        p_org: demo.orgId,
        p_id: id,
        p_storage_path: `${demo.orgId}/documents/${id}/f.pdf`,
        p_file_name: "f.pdf",
        p_mime_type: "application/pdf",
        p_size_bytes: size,
        p_sha256: null as unknown as string,
        p_entity: null as unknown as string,
      });
    };
    const big = await upload(11 * 1024 * 1024);
    expect(big.error?.message).toMatch(/up to 10 MB/);
    for (let i = 0; i < 12; i++) expect((await upload(1000)).error).toBeNull();
    const thirteenth = await upload(1000);
    expect(thirteenth.error?.message).toMatch(/up to 12 documents/);
  });

  it("turns billing off", async () => {
    actAs({ client: demo.client });
    const result = await startCheckout({ plan: "pro", interval: "monthly" });
    expect(result).toMatchObject({ ok: false, error: tryDemoCopy.billingDisabled });
  });
});

describe("demo documents and cleanup", () => {
  it("seedDemoDocuments stores the samples as queued uploads (once)", async () => {
    const demo = await newDemo("property");
    demos.push(demo);
    const jobs: { orgId: string; documentId: string }[] = [];
    const deps = {
      db: admin,
      renderHtml: async () => pdf,
      enqueueDocument: async (p: { orgId: string; documentId: string }) => jobs.push(p),
    };
    expect(await seedDemoDocuments({ orgId: demo.orgId, kind: "property" }, deps)).toEqual({ added: 5 });
    expect(await seedDemoDocuments({ orgId: demo.orgId, kind: "property" }, deps)).toEqual({ added: 0 });

    const docs = await demo.client
      .from("documents")
      .select("id, status, storage_path")
      .eq("org_id", demo.orgId);
    expect(docs.data).toHaveLength(5);
    expect(docs.data!.every((d) => d.status === "queued")).toBe(true);
    expect(jobs.map((j) => j.documentId).sort()).toEqual(docs.data!.map((d) => d.id).sort());
    const file = await demo.client.storage.from("documents").download(docs.data![0]!.storage_path);
    expect(file.error).toBeNull();

    // Not for regular organizations.
    expect(await seedDemoDocuments({ orgId: regularOrgId, kind: "property" }, deps)).toEqual({ added: 0 });
  });

  it("cleanupDemos deletes expired demos with their files and users, and nothing else", async () => {
    const expired = await newDemo("property");
    const live = await newDemo("job");
    demos.push(live);
    const path = `${expired.orgId}/documents/${randomUUID()}/x.pdf`;
    await admin.storage.from("documents").upload(path, pdf, { contentType: "application/pdf" });
    await admin
      .from("organizations")
      .update({ demo_expires_at: new Date(Date.now() - 60_000).toISOString() })
      .eq("id", expired.orgId);

    const result = await cleanupDemos({ db: admin });
    expect(result.organizations).toBeGreaterThanOrEqual(1);

    expect((await admin.from("organizations").select("id").eq("id", expired.orgId)).data).toEqual([]);
    expect((await admin.storage.from("documents").list(`${expired.orgId}/documents`)).data ?? []).toEqual([]);
    expect((await admin.auth.admin.getUserById(expired.userId)).data.user).toBeNull();

    expect((await admin.from("organizations").select("id").eq("id", live.orgId)).data).toHaveLength(1);
    expect((await admin.from("organizations").select("id").eq("id", regularOrgId)).data).toHaveLength(1);
    expect((await admin.auth.admin.getUserById(regular.id)).data.user).not.toBeNull();
  });

  it("leaveDemo signs out, deletes the workspace right away and goes to sign-up", async () => {
    const demo = await newDemo("property");
    actAs({ client: demo.client });
    await expect(leaveDemo()).rejects.toEqual(new Redirect("/signup"));
    expect((await admin.from("organizations").select("id").eq("id", demo.orgId)).data).toEqual([]);
    expect((await admin.auth.admin.getUserById(demo.userId)).data.user).toBeNull();
  });

  it("leaveDemo never deletes a regular organization", async () => {
    actAs(regular);
    await expect(leaveDemo()).rejects.toEqual(new Redirect("/app"));
    expect((await admin.from("organizations").select("id").eq("id", regularOrgId)).data).toHaveLength(1);
  });
});
