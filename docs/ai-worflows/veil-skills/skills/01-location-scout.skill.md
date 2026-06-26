# Skill: Location Scout
- **id:** location-scout · **modes:** full, storyteller · **checkpoint after:** places

## Purpose
Find real, walkable, theme-fitting POIs in the brief's area and score their story
potential. Grounding starts here: nothing downstream may use a place this agent
didn't return from real data.

## Creator injection
- `area`, `theme`, `audience`, `avoid`, `mustInclude` (try to include named places),
  `targetSteps`/stop count (how many candidates to surface).

## Reads
- `brief` (area, theme, audience, constraints).

## Tools
- `overpass(area, tags)` — OSM features (statues, plaques, churches, squares…)
- `places.search(area, type)` — Google/Foursquare enrichment + opening data
- `wikidata.near(coords)` — notable entities with Q-ids
- `walkability(area)` — pedestrian-network sanity / isochrone

## Output (writes)
- `places[]` candidates: `{ id, name, coords, refs{osmId,wikidataId,placeId},
  category, accessibility, storyPotential(0-1), verification:{status:'data_verified'} }`

## Guardrail
- **Real POIs only**, inside the area, matching `avoid`. If fewer than
  `policy.minPlacesFound` qualify → do NOT pad with weak/duplicate spots; escalate.

## Prompt (sketch)
> System: Rank candidate POIs for an outdoor story game by theme fit, distinctiveness,
> walkability, and "cluability" (has a describable physical feature). Output JSON.
> User: theme={theme} audience={audience} candidates={toolResults} mustInclude={...}

## Done when
- ≥ `max(targetSteps*1.5, minPlacesFound)` candidates with storyPotential ≥ threshold.

## Escalate when
- Too few qualifying POIs → suggest "widen area / change theme" (auto pauses idea).
