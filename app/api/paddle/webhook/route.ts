import { PaddleEvent, applyPaddleEvent } from "@/lib/billing/sync";
import { verifyPaddleSignature } from "@/lib/billing/paddle";
import { clientIp, ipInCidrs, paddleWebhookCidrs } from "@/lib/billing/paddle-ips";
import { serverEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Paddle webhook (notification destination). In production only Paddle's published IPs are accepted (403 otherwise;
 * 503 if the list can't be loaded, so Paddle retries). Verifies `Paddle-Signature` on the raw body
 * (PADDLE_WEBHOOK_SECRET), then applies the event with the service-role client (lib/billing/sync.ts - idempotent).
 * 400 for a bad signature or body; 500 makes Paddle retry.
 */
export async function POST(request: Request) {
  const env = serverEnv();
  const secret = env.PADDLE_WEBHOOK_SECRET;
  if (!secret) return new Response("Billing isn't configured.", { status: 503 });
  const checkIp =
    env.PADDLE_WEBHOOK_IP_CHECK === "on" ||
    (env.PADDLE_WEBHOOK_IP_CHECK === "auto" && process.env.NODE_ENV === "production");
  if (checkIp) {
    let cidrs: string[];
    try {
      cidrs = await paddleWebhookCidrs(env.PADDLE_ENVIRONMENT);
    } catch (error) {
      // 503 makes Paddle retry later instead of dropping the event.
      console.error("paddle webhook: IP list unavailable", { error: (error as Error).message });
      return new Response("Try again later.", { status: 503 });
    }
    const ip = clientIp(request.headers);
    if (!ip || !ipInCidrs(ip, cidrs)) {
      console.warn("paddle webhook: rejected source IP", { ip });
      return new Response("Forbidden.", { status: 403 });
    }
  }
  const body = await request.text();
  if (!verifyPaddleSignature(body, request.headers.get("paddle-signature"), secret)) {
    return new Response("Invalid signature.", { status: 400 });
  }
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return new Response("Invalid body.", { status: 400 });
  }
  const event = PaddleEvent.safeParse(json);
  if (!event.success) return new Response("Invalid event.", { status: 400 });
  try {
    await applyPaddleEvent(createSupabaseAdminClient(), event.data);
  } catch (error) {
    console.error("paddle webhook failed", {
      type: event.data.event_type,
      id: event.data.event_id,
      error: (error as Error).message,
    });
    return new Response("Error applying the event.", { status: 500 });
  }
  return Response.json({ received: true });
}
