import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addMember, adminClient, cleanup, createOrg, createUser, setPlan, type TestUser } from "../helpers";
import { actAs } from "../next-mocks";

/** Paddle is mocked: these tests cover who may do what and what we send, not Paddle itself. */
const fake = vi.hoisted(() => ({ configured: true, api: vi.fn() }));
vi.mock("@/lib/billing/paddle", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/billing/paddle")>();
  return {
    ...actual,
    billingConfigured: () => fake.configured,
    paddleApi: (path: string, _schema: unknown, init: unknown) => {
      if (!fake.configured) throw new actual.BillingNotConfigured();
      return fake.api(path, init);
    },
    priceIdFor: (plan: string, interval: string) => (interval === "monthly" ? `pri_${plan}_monthly` : null),
  };
});

const actions = await import("@/features/billing/actions");
const admin = adminClient();
let owner: TestUser, adminUser: TestUser;
let orgId: string;

beforeAll(async () => {
  [owner, adminUser] = await Promise.all(["ba-owner", "ba-admin"].map(createUser));
  orgId = (await createOrg(owner, "Billing Org", "property", { plan: "free" })).id;
  await addMember(orgId, adminUser, "admin");
});
afterAll(() => cleanup([orgId], [owner, adminUser]));
beforeEach(() => {
  fake.configured = true;
  fake.api.mockReset().mockImplementation(async (path: string) => {
    if (path === "/transactions")
      return { id: "txn_1", checkout: { url: "https://app.test/app/checkout?_ptxn=txn_1" } };
    if (path.endsWith("/portal-sessions"))
      return { urls: { general: { overview: "https://customer-portal.paddle.test/o" } } };
    return {};
  });
});

describe("billing actions", () => {
  it("only owners can start checkout or open the portal", async () => {
    actAs(adminUser);
    expect((await actions.startCheckout({ plan: "pro", interval: "monthly" })).ok).toBe(false);
    expect((await actions.openBillingPortal()).ok).toBe(false);
    expect(fake.api).not.toHaveBeenCalled();
  });

  it("checkout creates a Paddle transaction tagged with the org and returns its checkout URL", async () => {
    actAs(owner);
    expect(await actions.startCheckout({ plan: "pro", interval: "monthly" })).toEqual({
      ok: true,
      data: { url: "https://app.test/app/checkout?_ptxn=txn_1" },
    });
    expect(fake.api).toHaveBeenCalledWith("/transactions", {
      method: "POST",
      body: expect.objectContaining({
        items: [{ price_id: "pri_pro_monthly", quantity: 1 }],
        custom_data: { org_id: orgId },
      }),
    });
    expect(fake.api.mock.calls[0]![1].body).not.toHaveProperty("customer_id");
    // Checkout opens on the account's default payment link: a per-transaction checkout.url needs an approved
    // domain (transaction_checkout_url_domain_is_not_approved), even in the sandbox.
    expect(fake.api.mock.calls[0]![1].body).not.toHaveProperty("checkout");
    // The plan changes only via the webhook.
    expect(
      (await admin.from("subscriptions").select("plan").eq("org_id", orgId).maybeSingle()).data,
    ).toBeNull();
  });

  it("an org with a Paddle subscription switches it in place (upgrade now, downgrade next bill)", async () => {
    actAs(owner);
    await admin.from("subscriptions").upsert(
      {
        org_id: orgId,
        plan: "pro",
        status: "active",
        billing_customer_id: "ctm_1",
        billing_subscription_id: "sub_1",
      },
      { onConflict: "org_id" },
    );
    expect(await actions.startCheckout({ plan: "business", interval: "monthly" })).toEqual({
      ok: true,
      data: { url: "/app/settings/billing?changed=1" },
    });
    expect(fake.api).toHaveBeenLastCalledWith("/subscriptions/sub_1", {
      method: "PATCH",
      body: {
        items: [{ price_id: "pri_business_monthly", quantity: 1 }],
        proration_billing_mode: "prorated_immediately",
      },
    });
    await admin.from("subscriptions").update({ plan: "business" }).eq("org_id", orgId);
    await actions.startCheckout({ plan: "pro", interval: "monthly" });
    expect(fake.api.mock.lastCall![1].body.proration_billing_mode).toBe("prorated_next_billing_period");
  });

  it("an interval change is prorated now (Paddle rejects next-billing-period modes for it)", async () => {
    actAs(owner);
    await admin
      .from("subscriptions")
      .update({ plan: "business", billing_interval: "yearly", status: "active" })
      .eq("org_id", orgId);
    fake.api.mockClear();
    expect((await actions.startCheckout({ plan: "business", interval: "monthly" })).ok).toBe(true);
    expect(fake.api).toHaveBeenLastCalledWith("/subscriptions/sub_1", {
      method: "PATCH",
      body: {
        items: [{ price_id: "pri_business_monthly", quantity: 1 }],
        proration_billing_mode: "prorated_immediately",
      },
    });
  });

  it("a past-due subscription must fix its payment first: no Paddle call, no second subscription", async () => {
    actAs(owner);
    await admin.from("subscriptions").update({ status: "past_due" }).eq("org_id", orgId);
    fake.api.mockClear();
    const result = await actions.startCheckout({ plan: "business", interval: "monthly" });
    expect(result).toEqual({ ok: false, error: expect.stringMatching(/payment failed.*Manage billing/i) });
    expect(fake.api).not.toHaveBeenCalled(); // Paddle rejects PATCH on past_due; a new transaction would double up
    // The portal (where the card is fixed) still opens.
    expect((await actions.openBillingPortal()).ok).toBe(true);
  });

  it("a canceled subscription buys again as the same Paddle customer", async () => {
    actAs(owner);
    await admin.from("subscriptions").update({ status: "canceled" }).eq("org_id", orgId);
    await actions.startCheckout({ plan: "pro", interval: "monthly" });
    expect(fake.api.mock.lastCall).toEqual([
      "/transactions",
      expect.objectContaining({ body: expect.objectContaining({ customer_id: "ctm_1" }) }),
    ]);
  });

  it("the portal opens for the org's Paddle customer; unavailable plans and missing config are explained", async () => {
    actAs(owner);
    expect(await actions.openBillingPortal()).toEqual({
      ok: true,
      data: { url: "https://customer-portal.paddle.test/o" },
    });
    expect(fake.api).toHaveBeenLastCalledWith("/customers/ctm_1/portal-sessions", {
      method: "POST",
      body: { subscription_ids: ["sub_1"] },
    });
    expect(await actions.startCheckout({ plan: "business", interval: "yearly" })).toEqual({
      ok: false,
      error: "This plan can't be bought online yet — contact us.",
    });
    fake.configured = false;
    expect(await actions.startCheckout({ plan: "pro", interval: "monthly" })).toMatchObject({
      ok: false,
      code: "billing_not_configured",
    });
    expect(await actions.openBillingPortal()).toMatchObject({ ok: false, code: "billing_not_configured" });
    await setPlan(orgId, "free");
  });

  it("subscriptions can't be written by users (webhook only)", async () => {
    const { error } = await owner.client
      .from("subscriptions")
      .update({ billing_customer_id: "ctm_evil" })
      .eq("org_id", orgId)
      .select();
    expect(
      (await admin.from("subscriptions").select("billing_customer_id").eq("org_id", orgId).single()).data
        ?.billing_customer_id,
    ).toBe("ctm_1");
    expect(error === null || error.code === "42501").toBe(true);
  });
});
