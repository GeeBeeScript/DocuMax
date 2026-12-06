import type { NextRequest } from "next/server";
import { z } from "zod";
import { startDemo } from "@/lib/demo/start";

/**
 * POST /demo/start - form target of the /demo page (ADR-028). Same-origin posts only: a cross-site form must not
 * be able to swap a visitor's session for a demo one. Redirects (303) to the app or back to /demo with an error.
 */
const Form = z.object({ kind: z.enum(["property", "job"]).default("property") });

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host || safeHost(origin) !== host) {
    return new Response("Forbidden", { status: 403 });
  }

  const form = await request.formData().catch(() => null);
  const parsed = Form.safeParse({ kind: form?.get("kind") ?? undefined });
  const kind = parsed.success ? parsed.data.kind : "property";

  const { path } = await startDemo(kind);
  // Relative Location: correct behind the HTTPS proxy whatever scheme the app server sees.
  return new Response(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });
}

function safeHost(url: string): string | null {
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}
