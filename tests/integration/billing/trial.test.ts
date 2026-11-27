import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, cleanup, createUser, type TestUser } from "../helpers";

/** One month of Pro, no card: a user's first organization only; the plan falls back to Free when it ends. */
const admin = adminClient();
let user: TestUser;
const orgs: string[] = [];

const create = async (name: string) => {
  const { data, error } = await user.client.rpc("create_organization", {
    p_name: name,
    p_entity_kind: "job",
  });
  if (error || !data) throw error;
  orgs.push(data.id);
  return data.id;
};
const subOf = async (orgId: string) =>
  (await admin.from("subscriptions").select("*").eq("org_id", orgId).maybeSingle()).data;
const planOf = async (orgId: string) => (await admin.rpc("org_plan", { p_org: orgId })).data;

beforeAll(async () => {
  user = await createUser("trial-user");
});
afterAll(() => cleanup(orgs, [user]));

describe("free trial", () => {
  it("a user's first organization gets Pro for one month", async () => {
    const orgId = await create("Trial Co");
    const sub = await subOf(orgId);
    expect(sub).toMatchObject({ plan: "pro", status: "trialing", billing_customer_id: null });
    const days = (Date.parse(sub!.current_period_end!) - Date.parse(sub!.current_period_start!)) / 86_400_000;
    expect(days).toBeGreaterThanOrEqual(28);
    expect(days).toBeLessThanOrEqual(31);
    expect(await planOf(orgId)).toBe("pro");
    const { data: usage } = await user.client.rpc("org_usage", { p_org: orgId }).single();
    expect(usage).toMatchObject({ plan: "pro", documents_cap: 500, seats_cap: 5 });
  });

  it("their next organization starts on Free", async () => {
    const orgId = await create("Second Co");
    expect(await subOf(orgId)).toBeNull();
    expect(await planOf(orgId)).toBe("free");
  });

  it("when the trial period ends the org is on Free, without any job running", async () => {
    const orgId = orgs[0]!;
    await admin
      .from("subscriptions")
      .update({ current_period_end: new Date(Date.now() - 1000).toISOString() })
      .eq("org_id", orgId);
    expect(await planOf(orgId)).toBe("free");
  });

  it("users can't grant themselves a trial or read trial grants", async () => {
    const { data } = await user.client.from("trial_grants" as never).select("*");
    expect(data ?? []).toEqual([]);
    const { error } = await user.client.rpc("start_trial" as never);
    expect(error).not.toBeNull();
  });
});
