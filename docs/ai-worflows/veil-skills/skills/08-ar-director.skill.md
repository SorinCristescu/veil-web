# Skill: AR Director
- **id:** ar-director · **modes:** full (storyteller: optional narrator avatar only)

## Purpose
Assign AR presence per step from the asset library — which character/object appears,
its placement mode, and its short dialogue/hint reveal.

## Creator injection
- `arStyle` (luminous-ghost / historical-figure / narrator-voice), `tone`.

## Reads
- `steps[]`, `narrative.characters`, `places[].category`.

## Tools
- `assets.library.search(style, role)` (curated, licensed assets only).

## Output (writes)
- `steps[].media` `{ arAssetId, arMode:'surface'|'world', shortText, audioId? }`

## Guardrail
- Assets from the library only (no generated/unlicensed). Respect place character
  (no neon mascot on a war memorial).

## Done when
- Each AR step has an asset + placement + a one-line reveal consistent with the beat.

## Escalate when
- No suitable asset for a required role → flag for asset commissioning.
