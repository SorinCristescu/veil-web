# Skill: Playtester / Critic
- **id:** playtester · **modes:** full ONLY · **checkpoint after:** steps · **loops with:** puzzle-designer

## Purpose
Guarantee solvability. Given **only what a real player gets** (clue + map, NOT the
answer/placement), attempt each step; score it; send fixes back to Puzzle Designer.

## Creator injection
- target `difficulty` (the bar to hit), `audience`.

## Reads
- `steps[].clue`, `route`/map context — deliberately **not** the answer.

## Tools
- `llm.solveAttempt(clue, mapContext)` · `geo.checkReachable` · `difficulty.estimate`.

## Output (writes)
- `steps[].playtest` `{ solvable, ambiguity(0-1), difficulty, iterations, notes[] }`
- on fail: structured revision notes consumed by Puzzle Designer (loop ≤ maxCriticIterations).

## Guardrail
- Reject ambiguous (multiple valid answers), unsolvable, or off-target-difficulty steps.
- Loop with Puzzle Designer until `pass` or iteration cap → then escalate, never ship broken.

## Done when
- Pass rate ≥ `policy.minPlaytestPassRate` across steps; remaining fails escalated.

## Escalate when
- A step still fails after `maxCriticIterations` → surface diagnosis to creator.
