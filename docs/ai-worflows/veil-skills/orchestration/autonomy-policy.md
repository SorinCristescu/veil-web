# Autonomy & Auto-Approval Policy

How much the crew decides on its own. Set by `CreatorInputs.autonomy` +
`ApprovalPolicy`. The pipeline calls `evaluateGate(gate, spec, policy)` at each
checkpoint and either auto-approves, pauses for the creator, or hard-blocks.

## Autonomy levels
| Level | Behaviour |
|---|---|
| `interactive` | Pause at **every** checkpoint; creator approves/edits each artifact. |
| `assisted` | Auto-pass a checkpoint only when the gate verdict is `pass` **and** confidence ≥ 0.8; otherwise pause. |
| `auto` | Run unattended; auto-pass whenever the gate `pass`es policy; pause only on a blocker. The "10 ideas, build them" mode. |

Two gates are **never** auto-passed in any mode: the creator's **`ready` review**
and **admin approval** before publish.

## Per-checkpoint auto-pass criteria (`evaluateGate`)
| Gate (after agent) | Auto-pass when… | Pause / escalate when… |
|---|---|---|
| **places** (scout) | ≥ `minPlacesFound` real POIs, each `storyPotential ≥ minStoryPotential`, all `mustInclude` found | too few POIs, or a `mustInclude` missing → "widen area / drop place" |
| **route** (planner) | within `maxRouteKm` & `maxRouteWalkMin`, no unflagged hazard, ≥1 pause beat (full) | over distance/time, or a hazardous crossing with no alternative |
| **story** (narrative) | every beat cites ≥1 verified fact; voice matches `brandVoice` | a beat ungrounded, or theme unsupported by verified history |
| **steps** (playtester) | pass rate ≥ `minPlaytestPassRate`; all clues use vision-verified features (if required) | any step unsolvable after `maxCriticIterations` |
| **submit** (qa-gate) | — (human only) | any blocking issue: unverified fact in a clue, hazardous/inaccessible route, unsolvable step, age-inappropriate |

## Hard blockers (pause regardless of autonomy)
- Budget ceiling reached (`budget.usd ≥ budgetCeilingUsd`).
- Insufficient real POIs / unverifiable `mustInclude`.
- Vision/onsite verification missing for a clue-critical feature (when required).
- Puzzle unsolvable after the critic-loop cap.
- QA blocking issue (safety / accessibility / fact / age).

## What the creator sees in a batch
A board, one row per game: **stage · confidence · cost · escalation?**. In `auto`,
most rows progress to `ready` untouched; a few pause with a one-line, specific
blocker to resolve. The crew never ships a broken or ungrounded game to clear a queue.

## Mode note
- `storyteller` skips the **steps** checkpoint and the puzzle/playtester loop entirely;
  its gates are **places → route → story → submit**, and QA checks facts, safety,
  accessibility (not solvability).
