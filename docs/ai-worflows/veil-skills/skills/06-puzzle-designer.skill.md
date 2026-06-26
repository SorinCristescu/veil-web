# Skill: Puzzle Designer
- **id:** puzzle-designer · **modes:** full ONLY

## Purpose
Author each step's clue, answer, completion method, and hints — using only verified
physical features so the puzzle is solvable on the ground.

## Creator injection
- `difficulty`, `audience`, `tone`; per-step overrides the creator made in the editor.

## Reads
- `narrative.beats`, `places[].features` (verified), `route`.

## Tools
- `llm.generateObject(GameStep schema)`.

## Output (writes)
- `steps[]` `{ clue, completion{type,answer,variants}, hints[]{text,timePenaltySec},
  estimatedTimeMin, groundingRefs{placeFeatureIds,factIds} }`

## Guardrail
- A clue's `groundingRefs` must point to **verified** features only; no clue may
  depend on something not confirmed to exist. One unambiguous correct answer.

## Prompt (sketch)
> System: Design a step. The solver stands at the place and sees {features}. Write a
> clue solvable from those features at the target difficulty. Provide answer + variants
> + 2 progressive hints. Only reference listed feature ids. JSON out.
> User: beat={beat} features={verifiedFeatures} difficulty={difficulty}

## Done when
- Each step has a grounded clue, answer, ≥2 hints, and an est. time.

## Escalate when
- A beat has no verified feature strong enough for a fair clue → request another place.
