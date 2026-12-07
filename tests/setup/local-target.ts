/**
 * Integration tests create users, organizations and files and run catalog checks. They must only ever touch the
 * local Supabase stack - never a cloud project whose URL ended up in .env.local.
 */
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]", "host.docker.internal"]);

/** Names of the variables (among those given) that point anywhere but this machine. */
export function nonLocalTargets(env: Record<string, string | undefined>, keys: readonly string[]): string[] {
  return keys.filter((key) => {
    const value = env[key];
    if (!value) return false;
    try {
      return !LOCAL_HOSTS.has(new URL(value).hostname);
    } catch {
      return true;
    }
  });
}

export const INTEGRATION_TARGET_KEYS = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_DB_URL"] as const;
