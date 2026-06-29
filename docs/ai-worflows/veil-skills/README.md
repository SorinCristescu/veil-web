# Veil — Agent Skill Set & Orchestration

A skill-per-agent design for the AI game-creation crew, plus the orchestration that
runs it two ways:

- **Two product modes** — `full` (multi-step AR escape game) and `storyteller`
  (city-guide narration only, no puzzles).
- **Three autonomy levels** — `interactive` (approve every checkpoint),
  `assisted` (auto-pass when confident), `auto` (run unattended; "give the crew
  10 ideas and let them build piece by piece").

## How it fits together

```
Studio forms + chat
        |
        v
 [CreatorInputs]  ──Intake normalizes──►  per-idea RunConfig
        |                                        |
        |                          fan-out (batch-runner.ts)
        v                                        v
   10 ScenarioIdeas  ─────────────►  10 pipeline runs (pipeline.ts)
                                            |
            each run = a crew working a shared GameSpec, agent by agent,
            with checkpoints auto-resolved by ApprovalPolicy (or paused).
```

- `schemas/creator-inputs.ts` — the structured injection from the creator.
- `schemas/run-config.ts` — per-game config; which agents run per mode; checkpoints.
- `skills/*.skill.md` — one contract per agent (inputs, tools, output, guardrail, prompt, escalation).
- `orchestration/pipeline.ts` — the durable per-game workflow with auto/interactive gates.
- `orchestration/batch-runner.ts` — fan-out: N ideas -> N runs, with concurrency + a batch board.
- `orchestration/autonomy-policy.md` — exactly when AUTO self-approves vs escalates.

The shared `GameSpec` (places, route, narrative, steps, qa, audit...) is defined in
`Veil_AI_Game_Creation_Pipeline.md`. Skills read/write slices of it.

## Two ways the creator injects data

1. **Forms (structured)** — the Studio "New game / New batch" form populates
   `CreatorInputs` fields directly (city, area, theme, audience, difficulty,
   target steps/duration, languages, must-include / avoid, AR style, brand voice,
   autonomy, policy thresholds).
2. **Chat (free text)** — anything the creator types is captured as `chat` /
   `seedNotes`; the **Intake** agent parses it and merges it into the same fields,
   asking only for what's missing. Form and chat are interchangeable inputs to the
   same object.

## The "10 ideas" flow (auto mode)

1. Creator pastes ~10 ScenarioIdeas (or fills the batch form) + picks `mode` and
   `autonomy: 'auto'` and a `policy`.
2. Intake validates/normalizes -> `CreatorInputs` with 10 ideas.
3. `batch-runner` fans out 10 `pipeline` runs (bounded concurrency).
4. Each run executes its crew; checkpoints **auto-resolve** when the artifact clears
   the policy thresholds, otherwise the run **pauses and pings the creator** with the
   specific blocker.
5. Creator watches a batch board: each game shows stage, confidence, cost, and any
   escalations. Approve/edit the few that paused; the rest arrive at `ready`.
6. Final human gates never auto-pass: the creator's `ready` review and **admin
   approval** before publish.
