# Skill: Historian / Researcher
- **id:** researcher · **modes:** full, storyteller

## Purpose
Build a cited dossier per approved place: verified history `facts[]` and the
describable physical `features[]` that clues/narration can use.

## Creator injection
- `tone`, `mustInclude` themes, `audience` (reading level), `seedNotes` (local
  knowledge the creator wants included — treated as a *lead to verify*, not truth).

## Reads
- approved `places[]`.

## Tools
- `rag.retrieve(place)` over Wikipedia/Wikidata + curated local-history corpus
- `web.search` (fallback, must yield a citable source)
- `kb.localArchives` (optional per-city)

## Output (writes)
- `places[].facts[]` `{ text, source{kind,ref,retrievedAt}, confidence, verification }`
- `places[].features[]` `{ id, description, verification:'data_verified' }`

## Guardrail
- **Every fact carries a Source.** Uncited or low-confidence claims are stored but
  flagged `unverifiable` and may NOT be used by Puzzle/Narrative. Creator seedNotes
  must be corroborated before promotion.

## Prompt (sketch)
> System: Write only sourced facts. For each, attach the source ref. Extract concrete
> physical features (what a visitor can see/touch). No speculation. JSON out.
> User: place={place} retrieved={ragChunks} tone={tone} audience={audience}

## Done when
- Each place has ≥3 cited facts and ≥1 cited describable feature (or is dropped).

## Escalate when
- A `mustInclude` place has no citable history → flag to creator.
