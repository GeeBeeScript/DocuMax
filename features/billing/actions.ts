"use server";

import { z } from "zod";
import { RATE_LIMITED } from "@/lib/security/rate-limit";
import { allow } from "@/lib/security/rate-limit.server";
import { billingCopy } from "@/content/app";
import { fail, failCode, invalid, ok, type ActionResult } from "@/lib/actions/result";
import { ForbiddenError, hasRole } from "@/lib/auth/roles";
import { requireActiveOrg } from "@/lib/auth/session";
import { tryDemoCopy } from "@/content/try-demo";
import { BillingNotConfigured, billingConfigured, paddleApi, priceIdFor } from "@/lib/billing/paddle";
import { PLAN_IDS } from "@/lib/billing/plans";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CheckoutSchema } from "./schema";

/*
 * Billing Server Actions (owners only - PRD). They return a URL the browser goes to: Paddle checkout, the Paddle
 * customer portal, or back to the billing page after a plan change. The plan itself changes only when the signed
 * webhook arrives (lib/billing/sync.ts), never from these actions.
 */

const BILLING_PATH = "/app/settings/billing";
/** A Paddle subscription in these states can be changed in place instead of buying a second one. */
const CHANGEABLE = new Set(["active", "trialing"]);
/**
 * Paddle refuses item changes on a past_due subscription (only clearing a scheduled change is allowed), and buying a
 * new plan would leave a second subscription next to the failed one - the card has to be fixed first.
 */
const NEEDS_PAYMENT_FIX = new Set(["past_due"]);

const Transaction = z.object({ id: z.string(), checkout: z.object({ url: z.string().nullish() }).nullish() });
const PortalSession = z.object({ urls: z.object({ general: z.object({ overview: z.string() }) }) });

function billingError(error: unknown) {
  if (error instanceof BillingNotConfigured)
    return failCode("billing_not_configured", billingCopy.notConfigured);
  console.error("paddle call failed", { message: (error as Error).message });
  return fail("Couldn't reach the payment provider. Please try again.");
}

async function ownerContext() {
  const ctx = await requireActiveOrg();
  return hasRole(ctx.role, ["owner"]) ? ctx : null;
}

/**
 * Buy a paid plan (Paddle checkout for a new transaction), or - when the org already has a Paddle subscription  -
 * switch it to the new plan/interval in place: upgrades are charged pro rata now, downgrades are credited on the
 * next bill.
 */
export async function startCheckout(input: unknown): Promise<ActionResult<{ url: string }>> {
  const parsed = CheckoutSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const ctx = await ownerContext();
  if (!ctx) return fail(new ForbiddenError().message);
  if (ctx.org.demo_expires_at) return fail(tryDemoCopy.billingDisabled);
  if (!(await allow("billing", ctx.userId))) return fail(RATE_LIMITED);
  if (!billingConfigured()) return billingError(new BillingNotConfigured());
  const price = priceIdFor(parsed.data.plan, parsed.data.interval);
  if (!price) return fail(billingCopy.notAvailable);

  const supabase = await createSupabaseServerClient();
  const { data: sub } = await supabase
    .from("subscriptions")
    .select("billing_customer_id, billing_subscription_id, status, plan, billing_interval")
    .eq("org_id", ctx.org.id)
    .maybeSingle();
  if (sub?.billing_subscription_id && NEEDS_PAYMENT_FIX.has(sub.status)) {
    return fail(billingCopy.fixPaymentFirst);
  }
  try {
    if (sub?.billing_subscription_id && CHANGEABLE.has(sub.status)) {
      const upgrade = PLAN_IDS.indexOf(parsed.data.plan) > PLAN_IDS.indexOf(sub.plan as never);
      // Paddle rejects a billing-interval change with a *_next_billing_period mode (subscription_new_items_not_valid,
      // verified in the sandbox), so interval changes are prorated now - as are upgrades; same-interval downgrades
      // are credited on the next bill.
      const intervalChange = !!sub.billing_interval && sub.billing_interval !== parsed.data.interval;
      await paddleApi(`/subscriptions/${encodeURIComponent(sub.billing_subscription_id)}`, z.unknown(), {
        method: "PATCH",
        body: {
          items: [{ price_id: price, quantity: 1 }],
          proration_billing_mode:
            upgrade || intervalChange ? "prorated_immediately" : "prorated_next_billing_period",
        },
      });
      return ok({ url: `${BILLING_PATH}?changed=1` });
    }
    const transaction = await paddleApi("/transactions", Transaction, {
      method: "POST",
      body: {
        items: [{ price_id: price, quantity: 1 }],
        custom_data: { org_id: ctx.org.id },
        ...(sub?.billing_customer_id ? { customer_id: sub.billing_customer_id } : {}),
        // No `checkout.url`: Paddle then uses the account's default payment link ({APP_URL}/app/checkout, set by
        // `npm run paddle:setup`). A per-transaction URL must be on an approved domain - even in the sandbox  -
        // and fails with transaction_checkout_url_domain_is_not_approved otherwise (seen on a tunnel URL).
      },
    });
    if (!transaction.checkout?.url) return fail("Couldn't reach the payment provider. Please try again.");
    return ok({ url: transaction.checkout.url });
  } catch (error) {
    return billingError(error);
  }
}

/** Paddle customer portal: payment method, invoices and cancellation (cancellations apply at period end). */
export async function openBillingPortal(): Promise<ActionResult<{ url: string }>> {
  const ctx = await ownerContext();
  if (!ctx) return fail(new ForbiddenError().message);
  if (ctx.org.demo_expires_at) return fail(tryDemoCopy.billingDisabled);
  if (!(await allow("billing", ctx.userId))) return fail(RATE_LIMITED);
  const supabase = await createSupabaseServerClient();
  const { data: sub } = await supabase
    .from("subscriptions")
    .select("billing_customer_id, billing_subscription_id")
    .eq("org_id", ctx.org.id)
    .maybeSingle();
  if (!sub?.billing_customer_id) return fail("There's no billing account yet. Choose a plan first.");
  try {
    const session = await paddleApi(
      `/customers/${encodeURIComponent(sub.billing_customer_id)}/portal-sessions`,
      PortalSession,
      {
        method: "POST",
        body: sub.billing_subscription_id ? { subscription_ids: [sub.billing_subscription_id] } : {},
      },
    );
    return ok({ url: session.urls.general.overview });
  } catch (error) {
    return billingError(error);
  }
}
