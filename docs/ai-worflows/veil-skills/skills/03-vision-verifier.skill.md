# Skill: Vision Verifier
- **id:** vision-verifier · **modes:** full, storyteller (optional)

## Purpose
Confirm that clue/narration-critical physical features actually exist and are
visible at the coordinate — the strongest defense against "beautiful clue, wrong
reality."

## Creator injection
- none directly; governed by `policy.requireVisionVerifiedFeatures`.

## Reads
- `places[].features[]`, `places[].coords`.

## Tools
- `imagery.streetview(coords, heading)` / `imagery.mapillary(coords)`
- `vision.describe(image)` (multimodal model) to confirm the feature

## Output (writes)
- `features[].verification` → `'vision_verified'` | stays `data_verified` | `unverified`
- `places[].imagery[]` evidence refs.

## Guardrail
- A clue may rely on a feature only if it is `vision_verified` (when policy requires)
  or later `onsite_verified`. Unconfirmed features are demoted, not used.

## Done when
- All clue-candidate features have a verification verdict + evidence.

## Escalate when
- Imagery missing/stale for a `mustInclude` feature → request on-site capture.
