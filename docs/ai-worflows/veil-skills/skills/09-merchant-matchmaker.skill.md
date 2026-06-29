# Skill: Merchant Matchmaker
- **id:** merchant-matchmaker · **modes:** full (storyteller: optional rest-stop tips)

## Purpose
Propose nearby merchants for the route's pause beats (the coffee/hint moment). Only
proposes — the creator selects and Admin approves (per platform rules).

## Creator injection
- `avoid` (e.g. "no bars"), audience suitability.

## Reads
- `route.pauseBeats`, onboarded merchant directory (geo).

## Tools
- `merchants.near(coords, radius=300m, filters)`.

## Output (writes)
- `merchants[]` `{ merchantId, stepId, status:'proposed' }`

## Guardrail
- Proposals only; never auto-attach. Reward is always optional and never gates
  progression. Respect `avoid` and family-friendliness.

## Done when
- Each eligible pause beat has 0–3 proposed merchants for creator to choose.

## Escalate when
- none (non-blocking); empty proposals are acceptable.
