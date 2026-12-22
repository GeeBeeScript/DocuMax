import { afterEach, describe, expect, it, vi } from "vitest";
import {
  PADDLE_IPS_TTL_MS,
  clientIp,
  ipInCidrs,
  paddleWebhookCidrs,
  resetPaddleIpsCache,
} from "./paddle-ips";

afterEach(() => resetPaddleIpsCache());

const ok = (cidrs: string[]) =>
  vi.fn(async () => new Response(JSON.stringify({ data: { ipv4_cidrs: cidrs } }), { status: 200 }));

describe("ipInCidrs", () => {
  const cidrs = ["34.237.3.244/32", "10.0.0.0/8"];
  it("matches exact /32 addresses and ranges", () => {
    expect(ipInCidrs("34.237.3.244", cidrs)).toBe(true);
    expect(ipInCidrs("10.255.1.2", cidrs)).toBe(true);
    expect(ipInCidrs("::ffff:34.237.3.244", cidrs)).toBe(true);
  });
  it("rejects everything else, including junk and IPv6", () => {
    expect(ipInCidrs("34.237.3.245", cidrs)).toBe(false);
    expect(ipInCidrs("11.0.0.1", cidrs)).toBe(false);
    expect(ipInCidrs("2001:db8::1", cidrs)).toBe(false);
    expect(ipInCidrs("34.237.3", cidrs)).toBe(false);
    expect(ipInCidrs("34.237.3.999", cidrs)).toBe(false);
    expect(ipInCidrs("34.237.3.244", ["garbage", "1.2.3.4/40"])).toBe(false);
  });
});

describe("clientIp", () => {
  it("takes the right-most X-Forwarded-For entry (the one our proxy added)", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "6.6.6.6, 34.237.3.244" }))).toBe("34.237.3.244");
    expect(clientIp(new Headers({ "x-forwarded-for": "34.237.3.244" }))).toBe("34.237.3.244");
    expect(clientIp(new Headers())).toBeNull();
  });
});

describe("paddleWebhookCidrs", () => {
  it("fetches the environment's list and caches it for the TTL", async () => {
    const fetcher = ok(["1.2.3.4/32"]);
    expect(await paddleWebhookCidrs("production", fetcher, 0)).toEqual(["1.2.3.4/32"]);
    expect(fetcher).toHaveBeenCalledWith("https://api.paddle.com/ips", { cache: "no-store" });
    await paddleWebhookCidrs("production", fetcher, PADDLE_IPS_TTL_MS - 1);
    expect(fetcher).toHaveBeenCalledTimes(1);
    await paddleWebhookCidrs("sandbox", fetcher, 0);
    expect(fetcher).toHaveBeenLastCalledWith("https://sandbox-api.paddle.com/ips", { cache: "no-store" });
  });

  it("keeps using a stale list when a refresh fails, and throws with no list at all", async () => {
    await paddleWebhookCidrs("production", ok(["1.2.3.4/32"]), 0);
    const down = vi.fn(async () => new Response("", { status: 502 }));
    expect(await paddleWebhookCidrs("production", down, PADDLE_IPS_TTL_MS + 1)).toEqual(["1.2.3.4/32"]);
    await expect(paddleWebhookCidrs("sandbox", down, 0)).rejects.toThrow(/Paddle's webhook IPs/);
    const empty = vi.fn(async () => new Response(JSON.stringify({ data: { ipv4_cidrs: [] } })));
    await expect(paddleWebhookCidrs("sandbox", empty, 0)).rejects.toThrow();
  });
});
