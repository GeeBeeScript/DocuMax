import { afterEach, describe, expect, it, vi } from "vitest";
import { resetPaddleIpsCache } from "@/lib/billing/paddle-ips";

const env = {
  PADDLE_WEBHOOK_SECRET: "secret",
  PADDLE_WEBHOOK_IP_CHECK: "on",
  PADDLE_ENVIRONMENT: "production",
};
vi.mock("@/lib/env", () => ({ serverEnv: () => env }));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: vi.fn() }));
const { POST } = await import("./route");

const PADDLE_IP = "34.237.3.244";
const ipsResponse = () => new Response(JSON.stringify({ data: { ipv4_cidrs: [`${PADDLE_IP}/32`] } }));
const call = (ip?: string) =>
  POST(
    new Request("https://documax.online/api/paddle/webhook", {
      method: "POST",
      body: "{}",
      headers: { "paddle-signature": "ts=1;h1=bad", ...(ip ? { "x-forwarded-for": ip } : {}) },
    }),
  );

afterEach(() => {
  vi.unstubAllGlobals();
  resetPaddleIpsCache();
  env.PADDLE_WEBHOOK_IP_CHECK = "on";
});

describe("Paddle webhook source IP check", () => {
  it("rejects callers outside Paddle's published IPs, and requests without an IP", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ipsResponse()),
    );
    expect((await call("6.6.6.6")).status).toBe(403);
    expect((await call()).status).toBe(403);
  });

  it("lets Paddle's IPs through to the signature check (a bad signature is then a 400)", async () => {
    const fetcher = vi.fn(async () => ipsResponse());
    vi.stubGlobal("fetch", fetcher);
    expect((await call(PADDLE_IP)).status).toBe(400);
    expect(fetcher).toHaveBeenCalledWith("https://api.paddle.com/ips", { cache: "no-store" });
  });

  it("asks Paddle to retry (503) when the IP list can't be loaded", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 502 })),
    );
    expect((await call(PADDLE_IP)).status).toBe(503);
  });

  it("is skipped when switched off", async () => {
    env.PADDLE_WEBHOOK_IP_CHECK = "off";
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    expect((await call("6.6.6.6")).status).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
