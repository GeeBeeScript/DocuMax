import { config } from "dotenv";
import { looksMasked, MASKED_SECRET_HINT } from "../../lib/masked-secret";
import { INTEGRATION_TARGET_KEYS, nonLocalTargets } from "../setup/local-target";

// Same precedence as the worker: .env.local, then .env.
config({ path: ".env.local", quiet: true });
config({ path: ".env", quiet: true });

for (const key of [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
]) {
  if (!process.env[key]) {
    throw new Error(`${key} is missing. Start Supabase (npm run db:start), then run \`npm run env:local\`.`);
  }
  // A masked key would otherwise surface as "Cannot convert argument to a ByteString" deep inside fetch.
  if (looksMasked(process.env[key])) throw new Error(`${key} ${MASKED_SECRET_HINT}`);
}

// Never run against a cloud project: these tests create users, organizations and files.
const remote = nonLocalTargets(process.env, INTEGRATION_TARGET_KEYS);
if (remote.length) {
  throw new Error(
    `${remote.join(", ")} must point at the local Supabase stack (127.0.0.1) for integration tests. ` +
      "Cloud credentials don't belong in these variables in .env.local.",
  );
}
