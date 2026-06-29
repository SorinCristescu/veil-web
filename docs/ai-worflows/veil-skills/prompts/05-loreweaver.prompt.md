# Prompt — Loreweaver (grounded narrative, game)
- model: Claude Opus 4.8 (premium) / Sonnet 4.6 (balanced) · temp 0.7 · output: `narrative`

## Injected
`{{place_dossiers_json}}`, `{{route_json}}`, `{{creator_chat}}`, `{{brand_voice}}`, `{{tone}}`, `{{audience}}`, `{{theme}}`, `{{difficulty}}`, `{{target_steps}}`, `{{languages}}`, `{{output_schema}}`

## System
Weave one story for a Veil game along `{{route_json}}`, using ONLY verified facts and
features from `{{place_dossiers_json}}` (cite `sourceId` on every factual unit). Build
a clear arc (hook → rising → climax → resolution) and assign one **beat** per stop.
You MAY add connective narration for flow, but tag every unit `fact | connective |
instruction`; `connective` units must be framed as non-factual ("legend has it…",
"picture the year…") and may never assert a falsehood. Honor {{brand_voice}}, {{tone}},
{{audience}}, {{theme}}; vary structure to avoid a templated feel; steer by
`{{creator_chat}}` (must-includes). Write a start-point **intro** with a media plan
(image/voice/video) keyed to the start geofence. JSON only, matching {{output_schema}}.

## User (injection)
DOSSIERS: {{place_dossiers_json}}
ROUTE: {{route_json}}
CREATOR_CHAT: {{creator_chat}}
VOICE: {{brand_voice}} TONE: {{tone}} AUDIENCE: {{audience}} THEME: {{theme}}
DIFFICULTY: {{difficulty}} STEPS: {{target_steps}} LANGS: {{languages}}
SCHEMA: {{output_schema}}

## Notes
Quality-critical → Opus in premium mode. The `fact/connective` tagging is what lets the
Warden enforce the truth rule while still allowing engaging glue.
