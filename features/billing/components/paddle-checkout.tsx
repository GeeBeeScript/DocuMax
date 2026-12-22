"use client";

import Script from "next/script";
import { useCallback, useState } from "react";
import { FormAlert } from "@/components/app/form-alert";
import { billingCopy } from "@/content/app";

interface PaddleJs {
  Environment: { set(env: "sandbox" | "production"): void };
  Initialize(options: {
    token: string;
    /** Paddle Retain: the signed-in organization's Paddle customer id (never our own id or an email). */
    pwCustomer?: { id: string };
    eventCallback?: (event: { name?: string }) => void;
    checkout?: { settings?: { successUrl?: string; displayMode?: "overlay" } };
  }): void;
}

/**
 * Paddle's default payment link points here. Paddle.js opens the checkout for the `_ptxn` transaction in the URL
 * by itself once initialized; after payment we return to the billing page, which refreshes when the webhook lands.
 */
export function PaddleCheckout({
  token,
  environment,
  successPath,
  customerId,
}: {
  token: string;
  environment: "sandbox" | "production";
  successPath: string;
  /** Paddle customer id (ctm_…) once the organization has bought before; null for a first purchase. */
  customerId: string | null;
}) {
  const [failed, setFailed] = useState(false);
  const init = useCallback(() => {
    const paddle = (window as unknown as { Paddle?: PaddleJs }).Paddle;
    if (!paddle) return setFailed(true);
    const successUrl = new URL(successPath, window.location.origin).toString();
    if (environment === "sandbox") paddle.Environment.set("sandbox");
    paddle.Initialize({
      token,
      ...(customerId ? { pwCustomer: { id: customerId } } : {}),
      checkout: { settings: { displayMode: "overlay", successUrl } },
      eventCallback: (event) => {
        if (event.name === "checkout.completed") window.location.assign(successUrl);
        if (event.name === "checkout.closed")
          window.location.assign(new URL(successPath.split("?")[0]!, window.location.origin));
      },
    });
  }, [customerId, environment, successPath, token]);

  return (
    <>
      <Script
        src="https://cdn.paddle.com/paddle/v2/paddle.js"
        onReady={init}
        onError={() => setFailed(true)}
      />
      {failed ? (
        <FormAlert tone="danger">{billingCopy.checkoutFailed}</FormAlert>
      ) : (
        <p className="text-sm text-muted-foreground">{billingCopy.checkoutLoading}</p>
      )}
    </>
  );
}
