# Skill: Intake / Brief
- **id:** intake · **modes:** full, storyteller · **runs:** always, first

## Purpose
Turn the creator's Studio form + chat into a validated `CreatorInputs` (with N
`ScenarioIdea`s) and a per-idea `RunConfig`. It is the only agent that talks to the
creator conversationally; every other agent runs on structured state.

## Creator injection
- **Form fields →** `mode`, `autonomy`, `defaults`, `policy`, and per-idea
  `city, area, theme, audience, difficulty, targetSteps, targetDurationMin,
  languages, mustInclude, avoid, tone`.
- **Chat / pasted text →** `CreatorInputs.chat` and `ScenarioIdea.seedNotes`.
  Intake extracts structured fields from prose ("a spooky 1h family walk around the
  Old Town, avoid stairs") and fills gaps.
- **Batch paste →** a list of 10 short ideas, one per line/block → 10 ScenarioIdeas.

## Reads
- raw form payload + chat string.

## Tools
- `geocode(area.neighbourhood)` → center/polygon · `validatePolygon` ·
  `llm.generateObject(CreatorInputs schema)` to parse prose into fields.

## Output (writes)
- `CreatorInputs` (validated) → one `RunConfig` per idea (see run-config.ts).

## Guardrail
- Never invent constraints the creator didn't give; if a required field is missing
  AND can't be safely defaulted, ask one targeted question (interactive) or mark the
  idea `needs_input` (auto/batch) — don't guess city/area.

## Prompt (sketch)
> System: You normalize creator briefs into CreatorInputs JSON. Extract only what is
> stated or safely defaultable. Output strictly the schema. Flag missing essentials.
> User: {formPayload} + {chat}

## Done when
- Every idea has city + area + theme + audience + languages, a mode, and a RunConfig.

## Escalate when
- Missing city/area/theme and not inferable → ask (interactive) or `needs_input` (auto).
