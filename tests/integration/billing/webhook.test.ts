import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { signPaddleBody } from "@/lib/billing/paddle";
import { adminClient, cleanup, createOrg, createUser, type TestUser } from "../helpers";

process.env.PADDLE_WEBHOOK_SECRET = "pdl_ntfset_test_documax";
process.env.PADDLE_PRICE_PRO_MONTHLY = "pri_pro_monthly";
process.env.PADDLE_PRICE_BUSINESS_YEARLY = "pri_business_yearly";
const { POST } = await import("@/app/api/paddle/webhook/route");

const admin = adminClient();
let owner: TestUser;
let orgId: string;
const customer = `ctm_${randomUUID().slice(0, 8)}`;
const subscriptionId = `sub_${randomUUID().slice(0, 8)}`;

/** A Paddle notification, as Paddle would send it, signed with the test secret. */
function post(event: Record<string, unknown>, secret = process.env.PADDLE_WEBHOOK_SECRET!) {
  const payload = JSON.stringify({ notification_id: `ntf_${randomUUID()}`, ...event });
  return POST(
    new Request("http://localhost/api/paddle/webhook", {
      method: "POST",
      body: payload,
      headers: { "paddle-signature": signPaddleBody(payload, secret) },
    }),
  );
}
const subscriptionEvent = (
  type: string,
  occurredAt: string,
  {
    price = "pri_pro_monthly",
    interval = "month",
    status = "active",
    cancel = false,
    customData = { org_id: orgId } as Record<string, unknown> | null,
  } = {},
) => ({
  event_id: `evt_${randomUUID()}`,
  event_type: type,
  occurred_at: occurredAt,
  data: {
    id: subscriptionId,
    status,
    customer_id: customer,
    custom_data: customData,
    items: [
      { price: { id: price, custom_data: null, billing_cycle: { interval, frequency: 1 } }, quantity: 1 },
    ],
    current_billing_period: { starts_at: "2026-11-01T00:00:00Z", ends_at: "2026-12-01T00:00:00Z" },
    scheduled_change: cancel ? { action: "cancel", effective_at: "2026-12-01T00:00:00Z" } : null,
  },
});
const sub = async () =>
  (await admin.from("subscriptions").select("*").eq("org_id", orgId).maybeSingle()).data;
const plan = async () => (await admin.rpc("org_plan", { p_org: orgId })).data;

beforeAll(async () => {
  owner = await createUser("wh-owner");
  orgId = (await createOrg(owner, "Webhook Org", "property", { plan: "free" })).id;
});
afterAll(() => cleanup([orgId], [owner]));

describe("Paddle webhook", () => {
  it("rejects unsigned, wrongly signed and stale requests", async () => {
    expect((await POST(new Request("http://x", { method: "POST", body: "{}" }))).status).toBe(400);
    const event = subscriptionEvent("subscription.created", "2026-11-01T00:00:00Z");
    expect((await post(event, "pdl_wrong")).status).toBe(400);
    const payload = JSON.stringify(event);
    const old = signPaddleBody(
      payload,
      process.env.PADDLE_WEBHOOK_SECRET!,
      Math.floor(Date.now() / 1000) - 3600,
    );
    const res = await POST(
      new Request("http://x", { method: "POST", body: payload, headers: { "paddle-signature": old } }),
    );
    expect(res.status).toBe(400);
    expect(await sub()).toBeNull();
  });

  it("subscription events set customer, plan, interval, status and period; duplicates are ignored", async () => {
    const created = subscriptionEvent("subscription.created", "2026-11-01T00:00:00Z");
    expect((await post(created)).status).toBe(200);
    expect(await sub()).toMatchObject({
      billing_customer_id: customer,
      billing_subscription_id: subscriptionId,
      plan: "pro",
      billing_interval: "monthly",
      status: "active",
      current_period_end: "2026-12-01T00:00:00+00:00",
    });
    expect(await plan()).toBe("pro");
    // Same event again (Paddle retries): processed once.
    await admin.from("subscriptions").update({ plan: "business" }).eq("org_id", orgId);
    expect((await post(created)).status).toBe(200);
    expect((await sub())?.plan).toBe("business");
    await admin.from("subscriptions").update({ plan: "pro" }).eq("org_id", orgId);
  });

  it("applies plan changes and ignores events older than the last one applied", async () => {
    await post(
      subscriptionEvent("subscription.updated", "2026-11-05T00:00:00Z", {
        price: "pri_business_yearly",
        interval: "year",
      }),
    );
    expect(await sub()).toMatchObject({ plan: "business", billing_interval: "yearly" });
    await post(subscriptionEvent("subscription.updated", "2026-11-04T00:00:00Z"));
    expect((await sub())?.plan).toBe("business");
  });

  it("events without custom_data find the org by customer", async () => {
    await post(
      subscriptionEvent("subscription.updated", "2026-11-06T00:00:00Z", {
        price: "pri_business_yearly",
        interval: "year",
        customData: null,
      }),
    );
    expect((await sub())?.last_event_at).toBe("2026-11-06T00:00:00+00:00");
  });

  it("past due is flagged and keeps the plan; cancellation at period end keeps it until Paddle cancels", async () => {
    const business = { price: "pri_business_yearly", interval: "year" };
    await post(
      subscriptionEvent("subscription.past_due", "2026-11-10T00:00:00Z", { ...business, status: "past_due" }),
    );
    expect((await sub())?.payment_failed_at).not.toBeNull();
    expect(await plan()).toBe("business");
    await post(subscriptionEvent("subscription.updated", "2026-11-11T00:00:00Z", business));
    expect((await sub())?.payment_failed_at).toBeNull();

    await post(
      subscriptionEvent("subscription.updated", "2026-11-12T00:00:00Z", { ...business, cancel: true }),
    );
    expect(await sub()).toMatchObject({ cancel_at_period_end: true, status: "active" });
    expect(await plan()).toBe("business");
    await post(
      subscriptionEvent("subscription.canceled", "2026-12-01T00:00:00Z", { ...business, status: "canceled" }),
    );
    expect((await sub())?.status).toBe("canceled");
    expect(await plan()).toBe("free");
  });

  it("unknown prices, malformed data and unrelated events change nothing", async () => {
    const before = await sub();
    await post(
      subscriptionEvent("subscription.updated", "2027-01-01T00:00:00Z", { price: "pri_someone_else" }),
    );
    await post({
      event_id: `evt_${randomUUID()}`,
      event_type: "subscription.updated",
      occurred_at: "2027-01-02T00:00:00Z",
      data: { id: "x" },
    });
    await post({
      event_id: `evt_${randomUUID()}`,
      event_type: "customer.created",
      occurred_at: "2027-01-03T00:00:00Z",
      data: {},
    });
    expect(await sub()).toEqual(before);
  });
});
