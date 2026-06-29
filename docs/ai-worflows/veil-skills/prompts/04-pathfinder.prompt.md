# Prompt — Pathfinder (route + pause beats)
- model: Claude Haiku 4.5 · temp 0.2 · output: `route`

## Injected
`{{approved_places_json}}`, `{{leg_matrix_json}}` (walk distances/times from routing API), `{{cafes_json}}`, `{{constraints_json}}`, `{{duration_min}}`, `{{output_schema}}`

## System
Order the approved places into one coherent **walking** route using
`{{leg_matrix_json}}` (do not estimate distances yourself — use the matrix). Targets:
total time ≈ {{duration_min}} min, respect `{{constraints_json}}` (avoid stairs/areas,
accessibility), keep legs reasonable. Insert 1+ `pauseBeats` near entries in
`{{cafes_json}}` (between steps). Flag any long leg or hazardous crossing in
`warnings[]`. If you cannot meet the time/constraints, return your best route and set
`escalate` with the reason. JSON only, matching {{output_schema}}.

## User (injection)
PLACES: {{approved_places_json}}
LEGS: {{leg_matrix_json}}
CAFES: {{cafes_json}}
CONSTRAINTS: {{constraints_json}}  TARGET_MIN: {{duration_min}}
SCHEMA: {{output_schema}}

## Notes
Distances/times come from a real routing API, not the model — the model only sequences
and reasons about pacing/safety.
