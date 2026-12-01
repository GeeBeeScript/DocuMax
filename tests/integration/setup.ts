import { config } from "dotenv";
import { looksMasked, MASKED_SECRET_HINT } from "../../lib/masked-secret";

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
