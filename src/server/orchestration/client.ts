import { Inngest } from "inngest";

/**
 * The Veil Inngest client — durable orchestration for the AI game-creation
 * pipeline (durable steps, waitForEvent checkpoints, crons, fan-out).
 *
 * `isDev` follows NODE_ENV: in local dev it talks to the Inngest Dev Server
 * (no keys needed); in production it uses cloud mode with INNGEST_SIGNING_KEY /
 * INNGEST_EVENT_KEY from the environment. (Auto-detection otherwise defaults to
 * cloud mode, which 500s without a signing key.)
 */
export const inngest = new Inngest({
  id: "veil",
  isDev: process.env.NODE_ENV !== "production",
});
