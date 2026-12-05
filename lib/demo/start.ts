import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import type { DemoErrorCode } from "@/content/try-demo";
import { QUEUES, enqueue } from "@/lib/queue";
import { allow } from "@/lib/security/rate-limit.server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { deleteDemoOrganization, deleteDemoUser } from "./cleanup";
import { DEMO_MAX_ACTIVE, demoEmail, demoExpiry } from "./config";
import { demoSamples, type DemoKind } from "./samples";
import { seedDemoOrganization } from "./seed";

/**
 * Starts a demo for the current visitor (ADR-028): a throwaway user (random password, reserved email domain, no
 * email sent), signed in on this browser; an organization created through the normal RPC (so it gets the usual
 * owner membership and trial); then marked as a demo and filled with sample data. Returns where to send the visitor.
 *
 * The service-role client is used for the user, the demo expiry and the seed — always with the new organization's
 * id. Anything half-created is removed again if a step fails.
 */
export async function startDemo(kind: DemoKind): Promise<{ path: string; error?: DemoErrorCode }> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user: current },
  } = await supabase.auth.getUser();
  // Already signed in (a real account or a running demo): don't replace the session.
  if (current) return { path: "/app" };

  if (!(await allow("demo"))) return { path: "/demo?error=limited", error: "limited" };

  const admin = createSupabaseAdminClient();
  const active = await admin
    .from("organizations")
    .select("id", { count: "exact", head: true })
    .gt("demo_expires_at", new Date().toISOString());
  if (active.error) throw active.error;
  if ((active.count ?? 0) >= DEMO_MAX_ACTIVE) return { path: "/demo?error=busy", error: "busy" };

  let userId: string | null = null;
  let orgId: string | null = null;
  try {
    const password = randomBytes(24).toString("base64url");
    const email = demoEmail(randomUUID().slice(0, 12));
    const created = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: "Demo visitor", demo: true },
    });
    if (created.error || !created.data.user) throw created.error ?? new Error("demo user not created");
    userId = created.data.user.id;

    const signIn = await supabase.auth.signInWithPassword({ email, password });
    if (signIn.error) throw signIn.error;

    const org = await supabase.rpc("create_organization", {
      p_name: demoSamples(kind).orgName,
      p_entity_kind: kind,
    });
    if (org.error || !org.data) throw org.error ?? new Error("demo organization not created");
    orgId = org.data.id;

    const marked = await admin
      .from("organizations")
      .update({ demo_expires_at: demoExpiry().toISOString() })
      .eq("id", orgId);
    if (marked.error) throw marked.error;

    await seedDemoOrganization(admin, orgId, kind);
    await enqueue(QUEUES.demoSeed, { orgId, kind }, `demo-seed-${orgId}`);
    console.info("demo started", { orgId, kind });
    return { path: "/app" };
  } catch (error) {
    console.error("demo start failed", { message: (error as Error).message });
    await supabase.auth.signOut().catch(() => undefined);
    if (orgId) {
      // Mark it expired first: deleted now, or by the scheduled cleanup if this fails too.
      await admin.from("organizations").update({ demo_expires_at: new Date().toISOString() }).eq("id", orgId);
      await deleteDemoOrganization(admin, orgId, userId).catch(() => undefined);
    } else if (userId) await deleteDemoUser(admin, userId).catch(() => undefined);
    return { path: "/demo?error=failed", error: "failed" };
  }
}
