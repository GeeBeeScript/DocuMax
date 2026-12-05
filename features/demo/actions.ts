"use server";

import { redirect } from "next/navigation";
import { requireActiveOrg } from "@/lib/auth/session";
import { deleteDemoOrganization } from "@/lib/demo/cleanup";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * "Create your free account" from inside a demo: sign out, delete the demo workspace and its throwaway user right
 * away (the scheduled cleanup would do it later anyway), then go to sign-up. A regular organization is never
 * deleted here: deleteDemoOrganization only acts on organizations with a demo expiry.
 */
export async function leaveDemo(): Promise<void> {
  const ctx = await requireActiveOrg();
  if (!ctx.org.demo_expires_at) redirect("/app");

  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  await deleteDemoOrganization(createSupabaseAdminClient(), ctx.org.id, ctx.userId).catch((error: Error) =>
    console.error("demo delete failed; the scheduled cleanup will retry", {
      orgId: ctx.org.id,
      message: error.message,
    }),
  );
  redirect("/signup");
}
