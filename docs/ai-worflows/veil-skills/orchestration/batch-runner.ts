/**
 * batch-runner.ts — "give the crew 10 ideas" fan-out.
 * Takes a CreatorInputs with N ScenarioIdeas and launches N createGame runs,
 * with bounded concurrency, and exposes a batch board for the Studio UI.
 */
import { inngest } from './client';
import { intakeAgent } from './agents';     // wraps skills/00-intake.skill.md
import { toRunConfig } from './config';

export const runBatch = inngest.createFunction(
  { id: 'veil-create-batch', concurrency: { limit: 1 } },   // fan-out is cheap; child runs are limited
  { event: 'veil/batch.submitted' },
  async ({ event, step }) => {
    // 1) Intake normalizes the form + chat into CreatorInputs (validated, N ideas)
    const inputs = await step.run('intake', () => intakeAgent(event.data.formPayload, event.data.chat));

    // 2) Fan out: one createGame run per idea (auto mode -> unattended)
    const runs = inputs.ideas
      .filter(i => i.status !== 'needs_input')
      .map((idea, n) => ({
        name: 'veil/game.run.requested',
        data: { runConfig: toRunConfig(inputs, idea), idea, batchId: event.data.batchId, index: n },
      }));

    await step.sendEvent('launch-runs', runs);            // each handled by createGame

    // 3) Record the batch board (status per game streamed to Studio via subscription)
    await step.run('board', () => persistBatchBoard(event.data.batchId, inputs, runs.length));
    return { batchId: event.data.batchId, launched: runs.length,
             needsInput: inputs.ideas.filter(i => i.status === 'needs_input').map(i => i.ref) };
  },
);

/**
 * Batch board (read model the Studio renders):
 *   per game: { ideaRef, title, stage, confidence, costUsd, escalation?, readyAt? }
 * Most arrive at 'ready' unattended; a few pause with a specific blocker the
 * creator resolves; final 'ready' review + admin approval are always human.
 */
declare function persistBatchBoard(batchId: string, inputs: unknown, count: number): Promise<void>;
