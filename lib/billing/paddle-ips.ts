/**
 * Paddle webhook source IPs. Paddle publishes the addresses it sends webhooks from (`GET /ips`, `data.ipv4_cidrs`)
 * and they can change, so the list is fetched (never hard-coded) and cached. The webhook route rejects requests from
 * anywhere else, on top of the `Paddle-Signature` check.
 */
import { z } from "zod";

const IPS_URL = {
  sandbox: "https://sandbox-api.paddle.com/ips",
  production: "https://api.paddle.com/ips",
} as const;

const IpsResponse = z.object({ data: z.object({ ipv4_cidrs: z.array(z.string()).min(1) }) });

/** Refresh hourly; a stale list is still used if Paddle's endpoint is briefly unreachable. */
export const PADDLE_IPS_TTL_MS = 60 * 60 * 1000;

const cache = new Map<string, { cidrs: string[]; at: number }>();

export async function paddleWebhookCidrs(
  environment: keyof typeof IPS_URL,
  fetcher: typeof fetch = fetch,
  now = Date.now(),
): Promise<string[]> {
  const hit = cache.get(environment);
  if (hit && now - hit.at < PADDLE_IPS_TTL_MS) return hit.cidrs;
  try {
    const res = await fetcher(IPS_URL[environment], { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const cidrs = IpsResponse.parse(await res.json()).data.ipv4_cidrs;
    cache.set(environment, { cidrs, at: now });
    return cidrs;
  } catch (error) {
    if (hit) return hit.cidrs;
    throw new Error(`Couldn't load Paddle's webhook IPs: ${(error as Error).message}`);
  }
}

/** Test helper: forget cached lists. */
export function resetPaddleIpsCache() {
  cache.clear();
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let n = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const v = Number(part);
    if (v > 255) return null;
    n = n * 256 + v;
  }
  return n;
}

/** True if `ip` (IPv4, or IPv4-mapped IPv6 such as ::ffff:1.2.3.4) is inside one of the CIDRs. */
export function ipInCidrs(ip: string, cidrs: string[]): boolean {
  const addr = ipv4ToInt(ip.replace(/^::ffff:/i, ""));
  if (addr === null) return false;
  return cidrs.some((cidr) => {
    const [base, bitsRaw] = cidr.split("/");
    const start = ipv4ToInt(base ?? "");
    const bits = bitsRaw === undefined ? 32 : Number(bitsRaw);
    if (start === null || !Number.isInteger(bits) || bits < 0 || bits > 32) return false;
    const size = 2 ** (32 - bits);
    const network = Math.floor(start / size) * size;
    return addr >= network && addr < network + size;
  });
}

/**
 * The caller's IP as seen by our reverse proxy. Caddy sets X-Forwarded-For itself (it drops client-supplied values
 * unless a trusted proxy is configured), so the right-most entry is the address that connected to Caddy.
 */
export function clientIp(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for");
  const last = forwarded?.split(",").at(-1)?.trim();
  return last || headers.get("x-real-ip")?.trim() || null;
}
