# Skill: QA / Safety / Fact-Check Gate
- **id:** qa-gate · **modes:** full, storyteller · **checkpoint after:** submit (human, never auto)

## Purpose
The strict final critic over the whole spec. Produces the `QAReport` and the
readiness verdict; nothing is submittable until it passes.

## Creator injection
- `policy` (risk ceilings), `avoid`/accessibility constraints, `audience`.

## Reads
- the entire `GameSpec`.

## Tools
- `factcheck.verify(facts)` · `safety.area(route)` (hazards, lighting, area risk) ·
  `accessibility.check(route)`.

## Output (writes)
- `qa` `{ factChecks[], safety, accessibility, ageAppropriate, solvabilityPass,
  completeness, blockingIssues[], readiness(0-1), ready }`

## Guardrail
- **Hard gate.** Any blocking issue (unverified fact used in a clue, hazardous route,
  inaccessible vs constraints, unsolvable step, age-inappropriate) → `ready=false`,
  submission blocked, regardless of autonomy.

## Done when
- `ready=true` with no blocking issues → status `ready` (awaits creator final + admin).

## Escalate when
- Always surfaces blocking issues to the creator; never auto-clears them.
