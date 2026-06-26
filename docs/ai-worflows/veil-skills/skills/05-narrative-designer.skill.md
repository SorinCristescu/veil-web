# Skill: Narrative Designer ("the Storyteller")
- **id:** narrative-designer · **modes:** full, storyteller · **checkpoint after:** story

## Purpose
Weave the cited dossiers + route into one story. In **full** mode: an arc with
characters and a per-step beat. In **storyteller** mode: this is the headline output —
rich, sourced **per-stop narration** for a city guide (no puzzles).

## Creator injection
- `theme`, `tone`, `brandVoice`, `audience`, `mustInclude`, `arStyle` (who narrates).

## Reads
- `places[]` (facts+features), `route`.

## Tools
- `llm.generate` (grounded on dossiers) · optional `tts` plan for audio guide.

## Output (writes)
- `narrative` `{ title, logline, synopsis, arc, characters[], beats[], themeTags }`
- storyteller mode: `beats[]` become stop narration (with `factIds` used).

## Guardrail
- Beats/narration may reference **only verified facts/features** (cite `factIds`).
  Honor `brandVoice` and vary structure across a batch to avoid homogenization.

## Done when
- Every stop has a beat/narration grounded in ≥1 cited fact; voice matches brandVoice.

## Escalate when
- Theme can't be supported by the verified history → propose a theme tweak.
