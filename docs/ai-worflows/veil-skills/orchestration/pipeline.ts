/**
 * pipeline.ts — durable per-GAME workflow (one ScenarioIdea -> one GameSpec).
 * Stack: Inngest (durable steps + waitForEvent) + Vercel AI SDK agents + Claude.
 *
 * Mode-aware (full | storyteller) and autonomy-aware (interactive | assisted | auto).
 * Checkpoints either AUTO-RESOLVE via ApprovalPolicy or PAUSE for the creator.
 */
import { inngest } from './client';
import { AGENTS_BY_MODE, CHECKPOINTS } from '../schemas/run-config';
import * as agents from './agents';          // each wraps a skill (skills/*.skill.md)
import { evaluateGate } from './autonomy';   // policy-driven auto-approval

export const createGame = inngest.createFunction(
  { id: 'veil-create-game', concurrency: { limit: 5 }, retries: 3 },
  { event: 'veil/game.run.requested' },
  async ({ event, step }) => {
    const cfg = event.data.runConfig;                  // RunConfig for ONE idea
    let spec = await step.run('init', () => agents.initSpec(event.data));
    const plan = AGENTS_BY_MODE[cfg.mode];             // which agents run this mode

    const runAgent = async (id: string) => {
      // budget guard before every paid step
      if (spec.budget.usd >= cfg.budgetCeilingUsd)
        return pauseForCreator(step, spec, 'budget_exceeded');
      spec = await step.run(id, () => (agents as any)[id](spec, cfg));   // persisted + idempotent
      const cp = CHECKPOINTS.find(c => c.after === id);
      if (cp) spec = await resolveCheckpoint(step, spec, cfg, cp);
    };

    for (const id of plan) {
      if (id === 'puzzle-designer') { await criticLoop(step, spec, cfg, agents); continue; }
      if (id === 'playtester') continue; // handled inside criticLoop
      await runAgent(id);
    }

    // status is now 'ready' (set by qa-gate). Final human gates never auto-pass:
    await step.waitForEvent('creator-final', {
      event: 'veil/game.ready.approved', match: 'data.specId', timeout: '30d',
    });
    return { specId: spec.id, status: 'submitted' };   // -> existing admin review workflow
  },
);

/** Auto-resolve a checkpoint via policy, or pause and ping the creator. */
async function resolveCheckpoint(step, spec, cfg, cp) {
  if (cfg.autonomy !== 'interactive' && cp.autoResolvable) {
    const verdict = evaluateGate(cp.gate, spec, cfg.policy);   // pure function
    if (verdict.pass && (cfg.autonomy === 'auto' || verdict.confidence >= 0.8)) {
      return logCheckpoint(spec, cp.gate, 'auto-approved', verdict);
    }
    return pauseForCreator(step, spec, `${cp.gate}:${verdict.reason}`);
  }
  return pauseForCreator(step, spec, `${cp.gate}:awaiting-review`);
}

/** Puzzle Designer <-> Playtester critic loop (full mode). */
async function criticLoop(step, spec, cfg, agents) {
  for (let i = 0; i < cfg.maxCriticIterations; i++) {
    spec = await step.run(`puzzles-${i}`, () => agents['puzzle-designer'](spec, cfg));
    const verdict = await step.run(`playtest-${i}`, () => agents['playtester'](spec, cfg));
    if (verdict.passRate >= cfg.policy.minPlaytestPassRate) break;
    spec = agents.applyPlaytestNotes(spec, verdict);
    if (i === cfg.maxCriticIterations - 1)
      await pauseForCreator(step, spec, 'puzzles:unsolvable-after-max-iters');
  }
  // steps checkpoint
  const cp = { gate: 'steps', autoResolvable: true } as const;
  await resolveCheckpoint(step, spec, cfg, cp as any);
}

async function pauseForCreator(step, spec, reason: string) {
  await step.run('notify', () => agents.notifyCreator(spec, reason)); // in-app + email
  await step.waitForEvent(`resume-${spec.id}`, {
    event: 'veil/game.checkpoint.resolved',
    match: 'data.specId', timeout: '30d',
  });
  return spec;
}

function logCheckpoint(spec, gate, action, verdict) {
  spec.checkpoints.push({ stage: spec.status, actor: 'auto', action, diff: verdict.reason, at: new Date().toISOString() });
  return spec;
}
