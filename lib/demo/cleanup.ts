import type { SupabaseClient } from "@supabase/supabase-js";
import { purgePrefix, type StorageBucketLike } from "@/lib/storage/purge";
import type { Database } from "@/lib/supabase/database.types";
import { isDemoEmail } from "./config";

/**
 * Deleting demo organizations (ADR-028) with the service-role client: files first (every bucket, under the
 * organization's prefix), then the organization row (the database cascades everything else), then the demo user.
 * Only organizations with a demo expiry and users on the demo email domain are ever touched.
 */

type Db = SupabaseClient<Database>;
type Log = (message: string, meta: Record<string, unknown>) => void;

const BUCKETS = ["documents", "reports", "imports", "branding"] as const;

export interface DemoCleanupDeps {
  db: Db;
  now?: Date;
  batch?: number;
  log?: Log;
}

export async function cleanupDemos({
  db,
  now = new Date(),
  batch = 25,
  log = () => undefined,
}: DemoCleanupDeps) {
  const expired = await db
    .from("organizations")
    .select("id, created_by")
    .not("demo_expires_at", "is", null)
    .lt("demo_expires_at", now.toISOString())
    .order("demo_expires_at")
    .limit(batch);
  if (expired.error) throw expired.error;

  let organizations = 0;
  let users = 0;
  for (const org of expired.data) {
    const result = await deleteDemoOrganization(db, org.id, org.created_by);
    if (result.organization) organizations++;
    if (result.user) users++;
  }
  if (organizations) log("expired demos deleted", { organizations, users });
  return { organizations, users };
}

/** Deletes one demo organization (no-op for regular organizations) and, when given, its demo user. */
export async function deleteDemoOrganization(db: Db, orgId: string, userId: string | null) {
  const demo = await db.from("organizations").select("id").eq("id", orgId).not("demo_expires_at", "is", null);
  if (demo.error) throw demo.error;
  if (!demo.data.length) return { organization: false, user: false };
  for (const bucket of BUCKETS) {
    await purgePrefix(db.storage.from(bucket) as unknown as StorageBucketLike, orgId);
  }
  const deleted = await db
    .from("organizations")
    .delete()
    .eq("id", orgId)
    .not("demo_expires_at", "is", null)
    .select("id");
  if (deleted.error) throw deleted.error;
  const user = userId ? await deleteDemoUser(db, userId) : false;
  return { organization: deleted.data.length > 0, user };
}

/** Deletes the user only if it is a demo user that belongs to no organization any more. */
export async function deleteDemoUser(db: Db, userId: string): Promise<boolean> {
  const { data, error } = await db.auth.admin.getUserById(userId);
  if (error || !data.user || !isDemoEmail(data.user.email)) return false;
  const memberships = await db.from("memberships").select("org_id").eq("user_id", userId).limit(1);
  if (memberships.error) throw memberships.error;
  if (memberships.data.length) return false;
  const removed = await db.auth.admin.deleteUser(userId);
  if (removed.error) throw removed.error;
  return true;
}
