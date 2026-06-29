# Skill: Route Planner
- **id:** route-planner · **modes:** full, storyteller · **checkpoint after:** route

## Purpose
Order the stops into a sensible, safe, walkable path within the target time, and
place pause beats near cafés (full mode monetization / guide rest stops).

## Creator injection
- `targetDurationMin`, `avoid` (stairs/areas), `startPoint`/`endPoint`, audience pace.

## Reads
- approved `places[]`, `brief`.

## Tools
- `routing.walk(stops)` / `isochrone` · `places.cafes(near pauseBeat)` ·
  `hazards.crossings(path)`

## Output (writes)
- `route` `{ orderedStopIds, legs[], totalDistanceM, totalWalkMin, totalPlayMin,
  pauseBeats[], warnings[] }`

## Guardrail
- Respect `avoid` and `maxRouteKm/maxRouteWalkMin`; flag long legs and hazardous
  crossings as `warnings` (QA later hard-checks).

## Done when
- A connected route within targets, with ≥1 pause beat (full) and no unflagged hazard.

## Escalate when
- Can't fit target time / unavoidable hazard → propose trim or reorder to creator.
