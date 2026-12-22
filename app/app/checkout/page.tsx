import type { Metadata } from "next";
import { FormAlert } from "@/components/app/form-alert";
import { PageHeader } from "@/components/app/page-header";
import { billingCopy } from "@/content/app";
import { PaddleCheckout } from "@/features/billing/components/paddle-checkout";
import { getPaddleCustomerId } from "@/features/billing/queries";
import { requireActiveOrg } from "@/lib/auth/session";
import { serverEnv } from "@/lib/env";
import { tryDemoCopy } from "@/content/try-demo";

export const metadata: Metadata = { title: billingCopy.checkoutTitle };

/** Paddle checkout (the account's default payment link: {APP_URL}/app/checkout). */
export default async function CheckoutPage() {
  const ctx = await requireActiveOrg();
  const env = serverEnv();
  if (ctx.org.demo_expires_at) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={billingCopy.checkoutTitle} />
        <FormAlert tone="info">{tryDemoCopy.billingDisabled}</FormAlert>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={billingCopy.checkoutTitle} />
      {env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN ? (
        <PaddleCheckout
          token={env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN}
          environment={env.PADDLE_ENVIRONMENT}
          successPath="/app/settings/billing?checkout=success"
          customerId={await getPaddleCustomerId(ctx.org.id)}
        />
      ) : (
        <FormAlert tone="info">{billingCopy.notConfigured}</FormAlert>
      )}
    </div>
  );
}
