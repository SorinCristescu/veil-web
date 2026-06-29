import { config } from "dotenv";
config({ path: ".env.test", override: false });
config({ path: ".env", override: false });

// Default for tests that build public media URLs, so they don't depend on a
// (gitignored) .env.test entry being present.
process.env.R2_PUBLIC_BASE_URL ??= "https://cdn.test";
