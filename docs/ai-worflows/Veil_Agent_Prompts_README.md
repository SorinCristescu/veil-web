# Veil — Agent Prompt Library (dynamic injection)

One prompt per creation agent. Every prompt is **static and auditable**; all
variability is injected at runtime from app data, so the model is constrained to
the truth and steered by the creator without re-prompting.

## Why one prompt per agent (not a single template)
Each agent has a different job, different inputs, a different output schema, and a
different guardrail. A single template would either bloat or under-constrain. These
share a **common injection vocabulary** (below) and a **common shape**
(System → Injected inputs → Task → strict JSON output).

## Index (creation flow order)
| # | File | Agent | Stage |
|---|---|---|---|
| 00 | `00-intake.prompt.md` | Intake | normalize brief |
| 01 | `01-location-scout.prompt.md` | Location Scout | find real POIs |
| 02 | `02-chronicler.prompt.md` | Chronicler | cited history + features |
| 03 | `03-lens.prompt.md` | Lens | vision-verify features |
| 04 | `04-pathfinder.prompt.md` | Pathfinder | route + pause beats |
| 05 | `05-loreweaver.prompt.md` | Loreweaver | grounded narrative (game) |
| 06 | `06-riddlesmith.prompt.md` | Riddlesmith | clues/answers/hints |
| 07 | `07-proving-ground.prompt.md` | Proving Ground | playtest/critique |
| 08 | `08-atelier.prompt.md` | Atelier | media meta-prompts (img/video/3D/voice) |
| 09 | `09-apparition.prompt.md` | Apparition | AR direction |
| 10 | `10-bazaar.prompt.md` | Bazaar | merchant indirect hints |
| 11 | `11-polyglot.prompt.md` | Polyglot | RO/EN localization |
| 12 | `12-warden.prompt.md` | Warden | QA/safety/fact gate |
| 13 | `13-guide-narrator.prompt.md` | Loreweaver (guide) | 3-tier attraction narration |
| 14 | `14-feedback.prompt.md` | Feedback | parse human change requests |

## Shared injection vocabulary (filled by the app / pipeline)
Form + chat (Studio): `{{mode}}` game|guide · `{{brand_voice}}` · `{{tone}}` ·
`{{audience}}` · `{{languages}}` · `{{difficulty}}` · `{{target_steps}}` ·
`{{duration_min}}` · `{{theme}}` · `{{area_json}}` · `{{constraints_json}}` (avoid,
accessibility) · `{{must_include_json}}` · `{{media_prefs_json}}` (ar_style,
image_style, want_video, want_audio) · `{{creator_chat}}` (recent messages).

Pipeline state (GameSpec slices): `{{brief_json}}` · `{{poi_candidates_json}}` ·
`{{approved_places_json}}` · `{{place_dossiers_json}}` (facts+features+citations) ·
`{{verified_features_json}}` · `{{imagery_refs_json}}` · `{{route_json}}` ·
`{{narrative_json}}` · `{{steps_json}}` · `{{merchants_nearby_json}}` ·
`{{playtest_notes_json}}` · `{{attraction_json}}` · `{{tier}}` (guide) ·
`{{output_schema}}` (the Zod/JSON schema the agent must satisfy).

## Conventions
- Output is **strict JSON** matching `{{output_schema}}`; no prose outside JSON.
- Every factual unit cites a `sourceId` from `{{place_dossiers_json}}`.
- Each text unit is tagged `fact | connective | instruction` (truth rule).
- Models: Haiku for extraction/format, Sonnet default (incl. vision), Opus for
  premium narrative / hardest critique. Temperatures noted per agent.
