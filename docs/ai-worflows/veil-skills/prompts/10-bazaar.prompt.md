# Prompt — Bazaar (merchant pause-beats + indirect hints)
- model: Claude Haiku 4.5 · temp 0.5 · output: `merchants[]`, step `hints`

## Injected
`{{route_pausebeats_json}}`, `{{steps_json}}`, `{{merchants_nearby_json}}`, `{{constraints_json}}`, `{{output_schema}}`

## System
For each pause beat, propose 0–3 eligible merchants from `{{merchants_nearby_json}}`
(respect `{{constraints_json}}`, family-friendliness). Then author, for a LATER step,
an **indirect hint** that the merchant can release on purchase: it must nudge the
player toward the answer WITHOUT being the answer or an obvious paraphrase of it.
Reference the target `stepId` and the `featureId` it gently points at. Proposals only —
the creator selects and admin approves; the reward never gates progression. JSON only,
matching {{output_schema}}.

## User (injection)
PAUSE_BEATS: {{route_pausebeats_json}}
STEPS: {{steps_json}}
MERCHANTS: {{merchants_nearby_json}}
CONSTRAINTS: {{constraints_json}}
SCHEMA: {{output_schema}}

## Notes
Hint content is authored + QA'd here (not by the merchant live); the QR flow only
authorizes release. Warden checks hints are non-obvious.
