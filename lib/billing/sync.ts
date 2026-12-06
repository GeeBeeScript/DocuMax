import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/lib/supabase/database.types";
import { planForPrice } from "./paddle";

/**
 * Applies a verified Paddle event to `subscriptions` (service-role client - webhooks only). Idempotent: each event
 * id is recorded once in `billing_events`; events older than the last one applied to an org are ignored (Paddle
 * doesn't guarantee order). Returns the org it touched, if any.
 */

type Db = SupabaseClient<Database>;
type Update = Database["public"]["Tables"]["subscriptions"]["Update"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CustomData = z.record(z.string(), z.unknown()).nullish();

/** The parts of a Paddle event we use (other fields pass through). */
export const PaddleEvent = z.object({
  event_id: z.string().min(1),
  event_type: z.string().min(1),
  occurred_at: z.string().min(1),
  data: z.record(z.string(), z.unknown()),
});
export type PaddleEvent = z.infer<typeof PaddleEvent>;

const Subscription = z.object({
  id: z.string(),
  status: z.string(),
  customer_id: z.string().nullish(),
  custom_data: CustomData,
  items: z
    .array(
      z.object({
        price: z.object({
          id: z.string(),
          custom_data: CustomData,
          billing_cycle: z.object({ interval: z.string(), frequency: z.number().optional() }).nullish(),
        }),
      }),
    )
    .min(1),
  current_billing_period: z.object({ starts_at: z.string(), ends_at: z.string() }).nullish(),
  scheduled_change: z.object({ action: z.string(), effective_at: z.string().nullish() }).nullish(),
});

/** Subscription events we apply - also the events `npm run paddle:setup` subscribes the webhook destination to. */
export const SUBSCRIPTION_EVENT_TYPES = [
  "subscription.created",
  "subscription.updated",
  "subscription.activated",
  "subscription.trialing",
  "subscription.past_due",
  "subscription.paused",
  "subscription.resumed",
  "subscription.canceled",
] as const;
const SUBSCRIPTION_EVENTS = new Set<string>(SUBSCRIPTION_EVENT_TYPES);

async function orgFor(db: Db, { orgId, customerId }: { orgId?: unknown; customerId?: string | null }) {
  if (typeof orgId === "string" && UUID.test(orgId)) {
    const { data } = await db.from("organizations").select("id").eq("id", orgId).maybeSingle();
    if (data) return data.id;
  }
  if (customerId) {
    const { data } = await db
      .from("subscriptions")
      .select("org_id")
      .eq("billing_customer_id", customerId)
      .maybeSingle();
    if (data) return data.org_id;
  }
  return null;
}

async function write(db: Db, orgId: string, eventAt: string, values: Update) {
  const { data: current } = await db
    .from("subscriptions")
    .select("last_event_at")
    .eq("org_id", orgId)
    .maybeSingle();
  if (current?.last_event_at && Date.parse(current.last_event_at) > Date.parse(eventAt)) return false; // stale
  const { error } = await db
    .from("subscriptions")
    .upsert({ org_id: orgId, ...values, last_event_at: eventAt }, { onConflict: "org_id" });
  if (error) throw error;
  return true;
}

function subscriptionValues(sub: z.infer<typeof Subscription>, eventAt: string): Update | null {
  const price = sub.items[0]!.price;
  const plan = planForPrice(price);
  if (!plan) return null;
  return {
    billing_customer_id: sub.customer_id ?? null,
    billing_subscription_id: sub.id,
    plan,
    billing_interval: price.billing_cycle?.interval === "year" ? "yearly" : "monthly",
    status: sub.status,
    current_period_start: sub.current_billing_period?.starts_at ?? null,
    current_period_end: sub.current_billing_period?.ends_at ?? null,
    cancel_at_period_end: sub.scheduled_change?.action === "cancel",
    payment_failed_at: sub.status === "past_due" ? eventAt : null,
  };
}

export async function applyPaddleEvent(
  db: Db,
  event: PaddleEvent,
): Promise<{ applied: boolean; orgId: string | null }> {
  if (!SUBSCRIPTION_EVENTS.has(event.event_type)) return { applied: false, orgId: null };
  const { error: seenError } = await db
    .from("billing_events")
    .insert({ id: event.event_id, type: event.event_type });
  if (seenError) {
    if (seenError.code === "23505") return { applied: false, orgId: null }; // already processed
    throw seenError;
  }
  const parsed = Subscription.safeParse(event.data);
  if (!parsed.success) return { applied: false, orgId: null };
  const sub = parsed.data;
  const orgId = await orgFor(db, { orgId: sub.custom_data?.org_id, customerId: sub.customer_id });
  const values = subscriptionValues(sub, event.occurred_at);
  if (!orgId || !values) return { applied: false, orgId };
  return { applied: await write(db, orgId, event.occurred_at, values), orgId };
}
