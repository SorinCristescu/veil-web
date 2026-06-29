import { inngest } from "./client";
import { runLocationScout } from "@/server/ai/agents/location-scout";
import { runChronicler } from "@/server/ai/agents/chronicler";

/**
 * createGame — the durable creation pipeline (Phase 1: Setup slice).
 *
 *   init brief → Location Scout → [places checkpoint] → …
 *
 * Each step.run is persisted + idempotent (a crash replays from the last
 * completed step). The places checkpoint pauses with waitForEvent — no compute
 * held — until the creator approves (which emits veil/game.checkpoint.resolved).
 * Later phases append Research → Route → Story → Steps → … after this gate.
 */
export const createGame = inngest.createFunction(
  {
    id: "veil-create-game",
    triggers: [{ event: "veil/game.run.requested" }],
    concurrency: { limit: 5 },
    retries: 2,
  },
  async ({ event, step }) => {
    const gameId = event.data.specId as string;

    await step.run("location-scout", () => runLocationScout(gameId));

    // Places gate — wait for the creator's approval (resumable for up to 30d).
    await step.waitForEvent("places-approved", {
      event: "veil/game.checkpoint.resolved",
      match: "data.specId",
      timeout: "30d",
    });

    // S2 Research — enrich the approved pool with cited facts (idempotent).
    await step.run("chronicler", () => runChronicler(gameId));

    // A game continues to Build (route/story/steps); a guide is ready here.
    return { gameId, reached: "research_done" };
  },
);
