import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().url(),
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: z.string().min(1),
  CLERK_SECRET_KEY: z.string().min(1),
  CLERK_WEBHOOK_SECRET: z.string().min(1).optional(),
  R2_ENDPOINT: z.string().url(),
  R2_BUCKET: z.string().min(1),
  R2_ACCESS_KEY_ID: z.string().min(1),
  R2_SECRET_ACCESS_KEY: z.string().min(1),
  R2_PUBLIC_BASE_URL: z.string().url(),

  // --- AI game-creation pipeline (M0+) ---
  // LLM (Claude via Vercel AI SDK)
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  // Durable orchestration (Inngest)
  INNGEST_EVENT_KEY: z.string().min(1).optional(),
  INNGEST_SIGNING_KEY: z.string().min(1).optional(),
  // Human-in-the-loop review tokens + absolute app URL for action links
  REVIEW_TOKEN_SECRET: z.string().min(1).optional(),
  APP_URL: z.string().url().optional(),
  // Maps / routing (Mapbox)
  NEXT_PUBLIC_MAPBOX_TOKEN: z.string().min(1).optional(),
  MAPBOX_TOKEN: z.string().min(1).optional(),
  // Lens imagery (vision verification)
  MAPILLARY_TOKEN: z.string().min(1).optional(),
  // Generative media gateway (fal.ai)
  FAL_KEY: z.string().min(1).optional(),
  // Review email (Resend)
  RESEND_API_KEY: z.string().min(1).optional(),
  // Payments (deferred to M8)
  STRIPE_SECRET_KEY: z.string().min(1).optional(),
  STRIPE_WEBHOOK_SECRET: z.string().min(1).optional(),
});

// Partial validation: tests and build may not have every var. Parse lazily.
export const env = schema.partial().parse({
  DATABASE_URL: process.env.DATABASE_URL,
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
  CLERK_SECRET_KEY: process.env.CLERK_SECRET_KEY,
  CLERK_WEBHOOK_SECRET: process.env.CLERK_WEBHOOK_SECRET,
  R2_ENDPOINT: process.env.R2_ENDPOINT,
  R2_BUCKET: process.env.R2_BUCKET,
  R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
  R2_PUBLIC_BASE_URL: process.env.R2_PUBLIC_BASE_URL,

  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
  INNGEST_EVENT_KEY: process.env.INNGEST_EVENT_KEY,
  INNGEST_SIGNING_KEY: process.env.INNGEST_SIGNING_KEY,
  REVIEW_TOKEN_SECRET: process.env.REVIEW_TOKEN_SECRET,
  APP_URL: process.env.APP_URL,
  NEXT_PUBLIC_MAPBOX_TOKEN: process.env.NEXT_PUBLIC_MAPBOX_TOKEN,
  MAPBOX_TOKEN: process.env.MAPBOX_TOKEN,
  MAPILLARY_TOKEN: process.env.MAPILLARY_TOKEN,
  FAL_KEY: process.env.FAL_KEY,
  RESEND_API_KEY: process.env.RESEND_API_KEY,
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
});

export function requireEnv<K extends keyof typeof env>(key: K): NonNullable<(typeof env)[K]> {
  const value = env[key];
  if (value === undefined) throw new Error(`Missing required env var: ${key}`);
  return value as NonNullable<(typeof env)[K]>;
}
