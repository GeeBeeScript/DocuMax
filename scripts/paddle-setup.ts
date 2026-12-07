import { config } from "dotenv";
import { readFileSync, writeFileSync } from "node:fs";
import { SUBSCRIPTION_EVENT_TYPES } from "../lib/billing/sync";
import { setEnvValues } from "./env-file";
import {
  PRODUCT_MARKER,
  SINGLE_QUANTITY,
  allowsMultipleUnits,
  desiredPrices,
  findMatchingPrice,
  type ExistingPrice,
} from "./paddle-catalog";

/**
 * `npm run paddle:setup [-- --app-url https://your-app] [--production] [--env-file <path>]`
 *
 * Creates (or finds - safe to re-run) the Paddle catalog DocuMax needs: the DocuMax product, its four prices from
 * lib/billing/plans.ts, a client-side token for Paddle.js and, with --app-url, the account's default payment link
 * (`<app-url>/app/checkout` - Paddle refuses every transaction until one is set) and the notification destination
 * (`<app-url>/api/paddle/webhook`) for the subscription events lib/billing/sync.ts applies. Paddle requires https;
 * locally use a tunnel (`cloudflared tunnel --url http://localhost:3000`). Reads the key from and writes
 * ids/token/secret into .env.local, or `--env-file` (e.g. the server's app.env copy for the live account).
 * Prints ids only - never the API key, the client token or the webhook secret (RUNBOOKS.md → "Paddle setup").
 * Sandbox by default; refuses PADDLE_ENVIRONMENT=production without --production.
 */

class PaddleError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    path: string,
  ) {
    super(`${path} → HTTP ${status}${code ? ` (${code})` : ""}`);
  }
}

function args() {
  const argv = process.argv.slice(2);
  const i = argv.indexOf("--app-url");
  const raw = i >= 0 ? argv[i + 1] : undefined;
  if (raw && !/^https:\/\/[^\s/]+\/?$/.test(raw)) {
    throw new Error("--app-url must be the app's https origin, e.g. https://abc.trycloudflare.com");
  }
  const f = argv.indexOf("--env-file");
  return {
    appUrl: raw?.replace(/\/$/, ""),
    production: argv.includes("--production"),
    envFile: f >= 0 && argv[f + 1] ? argv[f + 1]! : ".env.local",
  };
}

async function main() {
  const { appUrl, production, envFile: ENV_FILE } = args();
  config({ path: ENV_FILE, quiet: true, override: true });
  const webhookUrl = appUrl ? `${appUrl}/api/paddle/webhook` : undefined;
  const key = process.env.PADDLE_API_KEY;
  const environment = process.env.PADDLE_ENVIRONMENT ?? "sandbox";
  if (!key) throw new Error(`Set PADDLE_API_KEY in ${ENV_FILE} first.`);
  if (environment === "production" && !production) {
    throw new Error(
      "PADDLE_ENVIRONMENT=production - re-run with --production if you really mean the live account.",
    );
  }
  const base = environment === "production" ? "https://api.paddle.com" : "https://sandbox-api.paddle.com";
  console.log(`Paddle ${environment}`);

  async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
    const res = await fetch(base + path, {
      method: init.method ?? "GET",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const json = (await res.json().catch(() => ({}))) as { data?: T; error?: { code?: string } };
    if (!res.ok) throw new PaddleError(res.status, json.error?.code, `${init.method ?? "GET"} ${path}`);
    return json.data as T;
  }

  const updates: Record<string, string> = {};

  // 1. Product
  type Product = { id: string; status: string; custom_data?: Record<string, unknown> | null };
  const products = await api<Product[]>("/products?status=active&per_page=200");
  let product = products.find((p) => p.custom_data?.app === PRODUCT_MARKER.app);
  if (product) {
    console.log(`✔ product exists        ${product.id}`);
  } else {
    const body = {
      name: "DocuMax",
      description: "Document processing and cost statements for property managers and contractors.",
      custom_data: PRODUCT_MARKER,
    };
    try {
      product = await api<Product>("/products", { method: "POST", body: { ...body, tax_category: "saas" } });
    } catch (e) {
      // "saas" must be enabled on the account; "standard" always is.
      if (!(e instanceof PaddleError) || e.status !== 400) throw e;
      console.log(
        "  tax category 'saas' not enabled on this account - using 'standard' (change it in Paddle later)",
      );
      product = await api<Product>("/products", {
        method: "POST",
        body: { ...body, tax_category: "standard" },
      });
    }
    console.log(`✔ product created       ${product.id}`);
  }

  // 2. Prices
  const existing = await api<ExistingPrice[]>(`/prices?product_id=${product.id}&per_page=200`);
  for (const want of desiredPrices()) {
    let price = findMatchingPrice(existing, want);
    if (price) {
      if (allowsMultipleUnits(price)) {
        await api(`/prices/${price.id}`, { method: "PATCH", body: { quantity: SINGLE_QUANTITY } });
        console.log(`✔ price fixed (qty 1)   ${price.id}  ${want.description}`);
      } else {
        console.log(`✔ price exists          ${price.id}  ${want.description}`);
      }
    } else {
      price = await api<ExistingPrice>("/prices", {
        method: "POST",
        body: {
          product_id: product.id,
          description: want.description,
          name: want.description,
          unit_price: { amount: want.amount, currency_code: "USD" },
          billing_cycle: want.billingCycle,
          quantity: SINGLE_QUANTITY,
          custom_data: { plan: want.plan, interval: want.interval },
        },
      });
      console.log(`✔ price created         ${price.id}  ${want.description}`);
    }
    updates[want.envKey] = price.id;
  }

  // 3. Client-side token for Paddle.js (public, but still not printed)
  // Paddle client tokens are prefixed per environment (test_ / live_): never reuse the sandbox one in production.
  const tokenPrefix = environment === "production" ? "live_" : "test_";
  if (process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN?.startsWith(tokenPrefix)) {
    console.log(`✔ client token          already set in ${ENV_FILE}`);
  } else {
    const token = await api<{ token: string }>("/client-tokens", {
      method: "POST",
      body: { name: "DocuMax web", description: "Paddle.js checkout on /app/checkout" },
    });
    updates.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN = token.token;
    console.log("✔ client token          created");
  }

  // 4. Default payment link - Paddle.js opens the checkout there for the transaction in `?_ptxn=`
  if (appUrl) {
    const want = `${appUrl}/app/checkout`;
    const current = await api<{ default_url: string | null }>("/settings/checkout-url");
    if (current.default_url === want) {
      console.log(`✔ default payment link  ${want}`);
    } else {
      await api("/settings/checkout-url", { method: "PATCH", body: { default_url: want } });
      const was = current.default_url ? ` (was ${current.default_url})` : "";
      console.log(`✔ default payment link  set to ${want}${was}`);
    }
  } else {
    console.log("· default payment link  skipped (pass --app-url https://…)");
  }

  // 5. Webhook destination (needs a public https URL - e.g. a cloudflared tunnel locally)
  if (webhookUrl) {
    type Destination = {
      id: string;
      description: string;
      destination: string;
      active: boolean;
      endpoint_secret_key: string;
      traffic_source: string;
    };
    const DESCRIPTION = "DocuMax subscriptions";
    // Sandbox: also receive Paddle's webhook-simulator events (e.g. a failed renewal) - the default is real
    // traffic only. Production keeps real traffic only.
    const trafficSource = environment === "production" ? "platform" : "all";
    const destinations = await api<Destination[]>("/notification-settings");
    let destination = destinations.find((d) => d.destination === webhookUrl);
    if (destination) {
      if (!destination.active || destination.traffic_source !== trafficSource) {
        await api(`/notification-settings/${destination.id}`, {
          method: "PATCH",
          body: { active: true, traffic_source: trafficSource },
        });
      }
      console.log(`✔ webhook exists        ${destination.id}  ${webhookUrl}`);
    } else {
      destination = await api<Destination>("/notification-settings", {
        method: "POST",
        body: {
          description: DESCRIPTION,
          type: "url",
          destination: webhookUrl,
          subscribed_events: SUBSCRIPTION_EVENT_TYPES,
          traffic_source: trafficSource,
        },
      });
      console.log(`✔ webhook created       ${destination.id}  ${webhookUrl}`);
    }
    updates.PADDLE_WEBHOOK_SECRET = destination.endpoint_secret_key;
    // One app per environment: switch off our older destinations (e.g. an expired tunnel URL) so Paddle doesn't
    // keep retrying them. Destinations someone else created (other descriptions) are left alone.
    for (const old of destinations) {
      if (old.active && old.description === DESCRIPTION && old.destination !== webhookUrl) {
        await api(`/notification-settings/${old.id}`, { method: "PATCH", body: { active: false } });
        console.log(`✔ webhook deactivated   ${old.id}  ${old.destination}`);
      }
    }
  } else {
    console.log("· webhook               skipped (pass --app-url https://…)");
  }

  writeFileSync(ENV_FILE, setEnvValues(readFileSync(ENV_FILE, "utf8"), updates));
  console.log(`\nUpdated ${ENV_FILE}: ${Object.keys(updates).join(", ")}`);
  console.log("Restart `npm run dev` so the app picks them up.");
}

main().catch((error) => {
  console.error(`✖ ${(error as Error).message}`);
  process.exit(1);
});
