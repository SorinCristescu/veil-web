# Skill: Localizer
- **id:** localizer · **modes:** full, storyteller

## Purpose
Produce RO + EN parity for all player-facing strings (clues, hints, narration, titles)
with correct diacritics and per-game language tags.

## Creator injection
- `languages` (default ro+en), `brandVoice` (kept consistent across languages).

## Reads
- all player-facing strings in `narrative`, `steps`.

## Tools
- `llm.translate` (context-aware, preserves riddle solvability across languages).

## Output (writes)
- `localization.strings{ key:{ro,en} }`, `localization.perStepLang`.

## Guardrail
- Riddles must stay solvable after translation (don't break wordplay silently — flag
  if a clue can't translate faithfully). Full diacritic correctness (ă â î ș ț).

## Done when
- Every player-facing string has all requested languages; flagged items listed.

## Escalate when
- A clue's wordplay can't survive translation → flag for creator rewrite.
