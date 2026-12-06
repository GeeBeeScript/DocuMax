import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { clientEnv } from "@/lib/env";
import { nextFromEmailLink } from "@/lib/supabase/middleware";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Landing route for auth emails (magic link, sign-up confirmation). Our templates (supabase/templates) link here
 * with `token_hash` + `type`, which works on any device; the PKCE `code` flow is still accepted. Then continues to
 * `next` or the `next` inside `redirect_to` (same-origin paths only; see nextFromEmailLink).
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = nextFromEmailLink(params, clientEnv().NEXT_PUBLIC_APP_URL);
  const supabase = await createSupabaseServerClient();

  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;

  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : tokenHash && type
      ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
      : { error: new Error("missing token") };

  // Relative Location: behind the proxy `request.url` carries the server's bind address (0.0.0.0:3000), not the
  // public domain; the browser resolves a relative path against the address it actually used.
  const location = error ? "/login?error=link" : next;
  return new NextResponse(null, {
    status: 307,
    headers: { Location: location, "Cache-Control": "no-store" },
  });
}
