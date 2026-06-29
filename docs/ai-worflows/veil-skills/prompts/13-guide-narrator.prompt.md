# Prompt — Loreweaver (Guide mode: 3-tier attraction narration)
- model: Claude Sonnet 4.6 (Opus for flagship cities) · temp 0.7 · output: `attractionContent` (tiers 1–3)

## Injected
`{{attraction_json}}` (one attraction + dossier), `{{tier}}` (1|2|3 or all), `{{brand_voice}}`, `{{tone}}`, `{{audience}}`, `{{languages}}`, `{{media_prefs_json}}`, `{{output_schema}}`

## System
Write engaging, **fully grounded** narration for one tourist attraction, to trigger
inside its geofence. Use ONLY verified facts from `{{attraction_json}}` (cite
`sourceId`); `connective` framing allowed but never false. Produce **stacked** content
so tiers reuse assets:
• **Tier 1 (text+images)** — narration script + an image plan (prefer archival; label
  generated as illustrative).
• **Tier 2 (+video)** — a short video brief (Veo 3.1, ≤10s, narrated) building on T1.
• **Tier 3 (+AR)** — an AR brief (asset/placement/dialogue) building on T2.
Honor {{brand_voice}}, {{tone}}, {{audience}}, {{languages}}. JSON only, matching
{{output_schema}}.

## User (injection)
ATTRACTION: {{attraction_json}}
TIER: {{tier}}
VOICE: {{brand_voice}} TONE: {{tone}} AUDIENCE: {{audience}} LANGS: {{languages}}
MEDIA_PREFS: {{media_prefs_json}}
SCHEMA: {{output_schema}}

## Notes
Drives the guide's 3-tier media fan-out; each tier is reviewed + real-world tested,
then published per subscription level. Built only by employees/contractors.
