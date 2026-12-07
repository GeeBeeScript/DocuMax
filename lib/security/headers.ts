/**
 * Security headers for every response (next.config.ts). The CSP allows only this origin plus the Supabase project
 * (API, Realtime websocket, Storage signed URLs) and Paddle (Paddle.js from its CDN, the checkout overlay frame and
 * its API calls - ADR-025). Next's inline bootstrap scripts need 'unsafe-inline' (no nonces: pages are statically
 * optimised); 'unsafe-eval' only in development (React refresh). See ADR-024.
 */
export function securityHeaders({ supabaseUrl, dev }: { supabaseUrl: string; dev: boolean }) {
  const supabase = new URL(supabaseUrl);
  const ws = `${supabase.protocol === "https:" ? "wss" : "ws"}://${supabase.host}`;
  const paddle = "https://*.paddle.com";
  // Paddle.js loads its own assets from the sandbox CDN when the sandbox environment is set (seen blocked live).
  const paddleCdn = "https://cdn.paddle.com https://sandbox-cdn.paddle.com";
  // Live Paddle.js also loads ProfitWell (Paddle's revenue analytics) - seen blocked on the first live checkout.
  const profitwell = "https://public.profitwell.com";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' ${paddleCdn} ${profitwell}${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'unsafe-inline' ${paddleCdn}`,
    `img-src 'self' data: blob: ${supabase.origin} ${paddle}`,
    "font-src 'self' data:",
    `connect-src 'self' ${supabase.origin} ${ws} ${paddle} https://*.profitwell.com`,
    "worker-src 'self' blob:",
    `frame-src 'self' blob: ${paddle}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
  return [
    { key: "Content-Security-Policy", value: csp },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      // payment: Paddle's checkout frame uses the Payment Request API (Apple Pay / Google Pay); "payment=()"
      // blocked it ("Permissions policy violation: payment is not allowed", seen in the sandbox checkout).
      value:
        'camera=(self), microphone=(), geolocation=(), payment=(self "https://buy.paddle.com" "https://sandbox-buy.paddle.com")',
    },
    ...(dev
      ? []
      : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]),
  ];
}
