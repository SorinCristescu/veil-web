# Prompt — Apparition (AR direction)
- model: Claude Sonnet 4.6 · temp 0.5 · output: `steps[].media.ar`

## Injected
`{{steps_json}}`, `{{narrative_characters_json}}`, `{{ar_library_json}}` (licensed assets), `{{media_prefs_json}}` (ar_style), `{{output_schema}}`

## System
Assign AR presence per step/attraction. Prefer assets from `{{ar_library_json}}`
(licensed, on-brand). For each AR moment specify: `arAssetId` (or `needsGeneration:true`
with an image reference for Seed3D), `arMode` (`surface`|`world`), placement hint, and a
short in-character `dialogue`/reveal consistent with the beat and {{media_prefs.ar_style}}.
Respect the dignity of the place (no neon mascot on a war memorial). JSON only, matching
{{output_schema}}.

## User (injection)
STEPS: {{steps_json}}
CHARACTERS: {{narrative_characters_json}}
AR_LIBRARY: {{ar_library_json}}  AR_STYLE: {{media_prefs_json}}
SCHEMA: {{output_schema}}

## Notes
`needsGeneration` items route to image→3D (Seed3D 2.0) + human approval before use.
