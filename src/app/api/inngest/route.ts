import { serve } from "inngest/next";
import { inngest } from "@/server/orchestration/client";
import { createGame } from "@/server/orchestration/pipeline";

/**
 * Inngest HTTP endpoint (GET introspection · PUT register · POST invoke).
 * The middleware (src/proxy.ts) exempts /api from auth + onboarding gates.
 */
export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [createGame],
});
