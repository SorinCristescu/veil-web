# Veil Creator Studio — AI-Assisted Game Creation (Single-Page Workspace)

## Context

Veil is an outdoor AR escape-game marketplace. The `docs/ai-worflows/` design set
specifies an **agentic, human-in-the-loop game-creation pipeline**: a durable Inngest
workflow advances one typed `GameSpec` through 11 stages, each owned by a specialized
Claude agent, with the creator approving artifacts at checkpoints. The guiding principle
is **truth-first: retrieve & verify, then generate** — nothing (place, feature, fact)
enters a game unless it traces to a real, cited, vision-verified source.

Today the codebase has the **scaffolding** (Inngest client + `/api/inngest` route with no
functions, an Anthropic `generateStructured` wrapper with haiku/sonnet/opus tiers, full
manual authoring CRUD, PostGIS geofences, a real Mapbox `MapCanvas`, Radix `Tabs`) but:
- the Studio is **multi-page** (`/studio`, `/games/new`, `/games/[id]/edit`,
  `/games/[id]/steps/[n]`) — the creator navigates between separate routes to build a game;
- the step editor uses a **fake SVG grid**, not the real map;
- there is **no `GameSpec`**, no `places`/`agent_runs`/`checkpoints`/`game_merchants`
  tables, and **zero of the 13 agents** or the pipeline function exist.

**Goal:** turn Creator Studio into a **professional, intuitive, single-page Creation
Workspace** where the creator does *all* creation work on one page — driven by a centered,
kokonutui-style **phase toolbar** (Setup · Build · Polish · Ship) sitting on the subtitle
line — and stand up the AI pipeline behind it, starting with a real Brief → Places slice.

**Confirmed decisions:** (1) First phase = Studio single-page shell + phase toolbar +
Brief→Places vertical slice. (2) Toolbar = **4 phase groups**, each panel holding its
sub-stages. (3) Toolbar built by **adapting the kokonutui `toolbar`** to Veil tokens.
(4) **Game (full) mode** first; guide/storyteller documented for later.

---

## Part A — The AI-assisted game-creation flow (descriptive)

### A.1 Principles (the rules everything serves)
- **Truth is the product.** Real places, buildings, statues, people, events, images. The
  *only* invented thing is **connective narration** ("Legend says…"), which may never
  assert a falsehood. Every text unit is tagged `fact | connective | instruction`.
- **A crew, not a prompt.** 13 tool-using agents, each owning one job, reading/writing a
  slice of one shared `GameSpec`. Output is inspectable and improvable agent-by-agent.
- **Human-in-the-loop by checkpoint.** The creator is the author; the pipeline proposes,
  the creator accepts/edits/rejects at gates. Admin approval is the final publish gate.
- **Durable & async.** Runs take minutes, pause for approval, retry, self-correct —
  a persisted Inngest workflow, not request/response.
- **Provenance everywhere.** Every write records agent · model · tokens · cost · citations.

### A.2 The shared state — `GameSpec`
One versioned JSONB document is the single source of truth during creation; each agent
reads a slice and writes a slice, persisted after each step. Key fields for trust:
`places[].verification`, `facts[].source`, and `steps[].groundingRefs` (a clue may only
reference verified features/facts). On **publish**, the spec is projected into normalized
runtime tables (`steps`, `places`, `media_assets`) which become authoritative for play.
Reference shapes: `docs/ai-worflows/Veil_AI_Game_Creation_Pipeline.md` §2 and
`veil-skills/schemas/creator-inputs.ts` (`CreatorInputs`, `ScenarioIdea`, `ApprovalPolicy`).

### A.3 The 11 stages, grouped into the 4 toolbar phases
Each stage is the **same triple**: *Studio panel → agent(s) → data slice written → HITL gate.*

| Phase (toolbar) | Stage | Agent(s) | Writes | Gate |
|---|---|---|---|---|
| **Setup** | S0 Brief *(START)* | Intake | `brief`, `RunConfig` | confirm brief |
| | S1 Places | Location Scout | `places[]` candidates + storyPotential | **Approve places** |
| | S2 Research + Verify | Chronicler → Lens | cited `facts[]`, `features[]`, `imagery`, `verification` | surfaced (mostly auto) |
| **Build** | S3 Route | Pathfinder | `route` (ordered stops, legs, pause beats, warnings) | **Approve route** |
| | S4 Story | Loreweaver | `narrative` (title, logline, per-stop beats) | **Approve story** |
| | S5 Steps & Puzzles | Riddlesmith ⇄ Proving Ground | `steps[]` (clue, answer, hints, geofence, playtest) | **Approve steps** |
| **Polish** | S6 Media | Atelier + Apparition | `media_assets` (image/voice/video/AR) | **Approve media** |
| | S7 Merchants | Bazaar | `game_merchants` + indirect hints | select merchants |
| | S8 Localize | Polyglot | `localization` (RO/EN parity) | resolve flags |
| **Ship** | S9 QA | Warden | `qa` report, `status=ready` | clear blockers (never auto) |
| | S10 Final + Submit *(END)* | — | `pricing`, `status=submitted` | **Submit** (human only) |

*(S11 Admin review → Publish is the existing admin-side workflow; projects spec → runtime tables.)*

### A.4 The status state machine
`draft →(Intake)→ scouting →(Scout)→ places_review →(creator)→ researching →(Chronicler/Lens)→
routing →(Pathfinder)→ route_review →(creator)→ story →(Loreweaver)→ story_review →(creator)→
steps →(Riddlesmith/Proving Ground)→ steps_review →(creator)→ media →(Atelier/Apparition)→
merchants →(Bazaar)→ localizing →(Polyglot)→ qa →(Warden)→ ready →(creator: price+submit)→
submitted →(admin)→ published`. Any `*_review` can branch to `changes_requested` and back
via **`revise.spec`** (re-runs only affected downstream agents).

### A.5 The critic loop (the part that earns trust)
Riddlesmith writes a clue+answer from verified features → Proving Ground gets **only what a
player sees** (clue + map) and scores solvability/ambiguity/difficulty → on fail it returns
notes and Riddlesmith revises, up to `maxCriticIterations`; still failing → escalate to the
creator with a diagnosis rather than ship a broken step.

### A.6 Autonomy & gates
`interactive` (pause every gate) · `assisted` (auto-pass when confident ≥0.8) · `auto`
(unattended; pause only on blockers — the "10 ideas" mode). `evaluateGate(gate, spec, policy)`
decides per checkpoint. Two gates **never** auto-pass: QA `ready` review and admin publish.
Hard blockers (any mode): budget ceiling, too few real POIs, unverifiable clue feature,
unsolvable step after cap, QA safety/accessibility/fact failure. (See
`veil-skills/orchestration/autonomy-policy.md`.)

### A.7 Human-in-the-loop channels
Each pause emits a `ReviewRequest` to **email + push + in-app** with a summary card and
**Approve / Edit / Request-changes / Open-in-Studio** actions (signed, single-use, expiring
tokens; money/publish stay in-app only). "Request changes" → `revise.spec`. (See
`Veil_Human_in_the_Loop_Review.md`.) The in-app surface is the Creation Workspace itself.

### A.8 Resumability & state persistence (what happens if the creator stops mid-creation)
**Yes — all progress is saved server-side; nothing lives only in the browser. "Resume" is
just re-opening `/studio/games/[id]`.** Three persisted signals reconstruct the exact state:

1. **Content** — `games.spec` (JSONB) + normalized rows (`places`, `steps`, …) + the
   `checkpoints` table (approval history). Every agent write **and every creator edit**
   persists to the DB immediately (panel edits autosave via server actions on change/blur,
   not only on a final "Save"), so approved artifacts and in-progress edits survive a closed
   laptop, refresh, or crash.
2. **Pointer** — `games.status` + `current_stage` record which stage the game is at; the
   workspace derives the active phase/stage from these on load. The `?phase=&stage=` URL
   params are a view convenience only — the DB is source of truth.
3. **Live pipeline** — the **Inngest durable workflow**: each `step.run` is persisted +
   idempotent (a crash replays from the last completed step, never from scratch, no partial
   corruption); agents run server-side **independent of the creator's browser** (closing the
   laptop never stops a running agent — they return and find it done); `step.waitForEvent`
   **pauses checkpoints without holding compute** (30-day timeout → auto-park + notify, never
   auto-approve), and resumes from exactly that gate when the creator clicks Approve.

**Resume entry points:** (a) direct `/studio/games/[id]` — workspace rebuilds state from the
DB; (b) a dashboard **"Resume" list** of games paused at a checkpoint / mid-build, each with a
one-line "what it needs from you". Live agent progress is reflected by polling/subscribing to
`status`/`current_stage` (Phase 4 adds realtime; Phase 1 reads on load + on action).

---

## Part B — Target Studio UX (single-page Creation Workspace)

### B.1 Routes
- **`/studio`** (dashboard) — unchanged in purpose: KPIs + games table; each row opens the
  workspace. *(Navigation only — no creation work here.)*
- **`/studio/games/[id]`** — **the Creation Workspace** (NEW). One page; all 11 stages happen
  here via client-side phase/stage state, URL-synced (`?phase=build&stage=steps`) so refresh
  and deep-links work. Replaces the separate `/edit` and `/steps/[n]` routes.
- **New Game** — a modal/drawer launched from `/studio` (the Brief form) that creates the
  game then routes into `/studio/games/[id]` at the Setup phase. *(Avoids a separate page.)*

### B.2 The header (the kokonutui phase toolbar on the subtitle line)
A 3-column workspace header:
- **Left:** game title (`h1`) + subtitle (status · city · cost meter), Space-Grotesk.
- **Center:** the **phase toolbar** — `Setup · Build · Polish · Ship` — adapted from the
  kokonutui `toolbar` (motion segmented control, active phase expands with its label),
  themed with Veil tokens (active = `text-primary`/brand). Horizontally centered, vertically
  aligned with the subtitle line.
- **Right:** primary actions (Preview, Submit) + autonomy selector (interactive/assisted/auto).

Each phase shows aggregate progress (e.g. Setup 2/3 done); a secondary **stage strip** under
the toolbar lists the active phase's sub-stages with per-stage status
(pending / running / needs-you / done).

### B.3 The body (three-pane, per the docs)
- **Left — stage rail:** the active phase's sub-stages with status, confidence, cost.
- **Center — stage panel:** the artifact for the active stage (Places list, Route, Story,
  Step editor, Media gallery…) with **Approve / Edit / Request-changes / Regenerate** — the
  reusable **GateBar** component wired to `checkpoints`.
- **Right — Map + Co-director chat:** the real `MapCanvas` (places/route/geofences) + a chat
  that injects `creator_chat` into the pipeline, plus a budget meter.

### B.4 Component decisions (asked at build time, per your request)
At each UI step I will ask which component to use. Known anchors: phase toolbar = **adapt
kokonutui toolbar**; map = existing **`MapCanvas`**; cards/headers = existing `DashCard`;
the step editor's fake SVG grid is **replaced** by `MapCanvas`. Open per-step choices include:
stage-rail (custom vs `Tabs` vertical), gate bar, chat panel, places/step cards, status pills.

---

## Part C — Gap analysis (exists → to build)

| Area | Exists | To build |
|---|---|---|
| Inngest client + `/api/inngest` route | ✅ (`server/orchestration/client.ts`, `app/api/inngest/route.ts`, functions: []) | the `createGame` pipeline fn + event types |
| AI SDK Anthropic wrapper | ✅ `server/ai/client.ts` `generateStructured`, tiers | per-agent modules + Zod output schemas + system prompts |
| Authoring CRUD (games/steps/hints/pricing/cover) | ✅ `server/authoring/*` | `submitForPipeline`, status transitions, `places`/`spec` access |
| PostGIS geofences, `answerSpec` | ✅ schema + GiST index | — |
| Map | ✅ `components/map/MapCanvas.tsx` (Mapbox) | wire into workspace + step editor |
| Tabs / segmented | ✅ Radix `ui/tabs.tsx` | the kokonutui phase toolbar (adapted) |
| `games.spec jsonb`, `game_status` enum | ❌ (status = text+CHECK, no spec) | migration: add `spec jsonb`, `current_stage`; extend status values |
| `places`, `agent_runs`, `checkpoints`, `game_merchants` tables | ❌ | migrations + Zod row types + CRUD |
| 13 agents, pipeline, critic loop | ❌ | build (riskiest first: Scout, Riddlesmith⇄Proving Ground) |
| Studio single-page workspace | ❌ (multi-page) | new `/studio/games/[id]` workspace |

---

## Part D — Step-by-step implementation plan

> Phase 1 (detailed below) is what we build first. Phases 2–5 are sequenced after.
> **At every UI step I will pause and ask you which component to use** before building it.

### PHASE 1 — Single-page workspace shell + phase toolbar + Brief→Places slice

**D1.1 Data spine for the spec (migration).**
Add to `games`: `spec jsonb` (the working `GameSpec`), `current_stage text`. Extend the
status set with the pipeline stages (`scouting`, `places_review`, …) — either widen the
CHECK constraint or introduce a `game_status` enum. Create the **`places`** table
(`id, game_id, name, geom geography(Point), refs jsonb, category, story_potential, ord,
verification, dossier jsonb, status`) and **`agent_runs`** + **`checkpoints`** tables for
provenance/HITL. Generate via `drizzle-kit` (migration 0012). Add Zod row types mirroring
`docs/ai-worflows/Veil_AI_Game_Creation_Pipeline.md` §2.

**D1.2 GameSpec types + spec accessors (server).**
Port the `GameSpec`/`Brief`/`PlaceDossier` shapes into `src/server/ai/spec.ts` as Zod
schemas. Add `server/authoring/spec.ts`: `readSpec(gameId)`, `writeSpecSlice(gameId, patch)`,
`appendAgentRun(...)`, `appendCheckpoint(...)`, status-transition helpers.

**D1.3 The phase toolbar component (UI).** *(Component decision: adapt kokonutui `toolbar`.)*
Create `components/dashboard/phase-toolbar.tsx` — 4 items (Setup/Build/Polish/Ship), motion
segmented control, Veil tokens, controlled `value`/`onValueChange`, per-phase progress.

**D1.4 Workspace shell (UI).** *(Component decisions per pane.)*
New route `app/(studio)/studio/games/[id]/page.tsx` → client `CreationWorkspace`:
3-column header (title/subtitle · phase toolbar · actions), stage strip, 3-pane body
(stage rail · stage panel · `MapCanvas` + chat). **The workspace derives the active
phase/stage from `games.status`/`current_stage` on load** (URL params only refine the view),
so a refresh/return restores the exact stage. Panel edits **autosave** through server actions
(persist on change/blur), never browser-only. Reuse `DashCard`, `getGameForCreator`.

**D1.5 GateBar component (UI).** *(Component decision.)*
`components/dashboard/gate-bar.tsx`: Approve / Edit / Request-changes / Regenerate, writes a
`checkpoints` row via a server action and advances `status`.

**D1.6 Brief stage (S0).**
Brief form (= `CreatorInputs`/`ScenarioIdea`) as a New-Game modal + the Setup→Brief panel.
Server action `submitBrief` → **Intake agent** (`generateStructured`, haiku) normalizes to
`spec.brief`, sets `status=scouting`, sends Inngest event `veil/game.run.requested`.

**D1.7 Pipeline skeleton + first agent (backend).**
Register `createGame` in `app/api/inngest/route.ts`. Implement the Inngest function for the
Setup phase only: `init → location-scout → gate('places')` (port `veil-skills/orchestration/
pipeline.ts` shape). Implement **Location Scout** (`server/ai/agents/location-scout.ts`,
sonnet) using Overpass/OSM + Wikidata + Places to write real `places[]` with `storyPotential`
(grounding proof). Writes `places` rows (`status=candidate`), `status=places_review`.

**D1.8 Places stage (S1) + approval.**
Places panel: candidate cards on the `MapCanvas` with story-potential scores; accept / remove
/ reorder / add-from-search; the **Approve places** gate (GateBar) writes the checkpoint and
advances `status=researching`. This closes the first end-to-end loop: Brief → Scout → human
approves real, grounded places — all on one page.

**Phase 1 verification:** create a game from the Brief modal → land in the workspace at Setup
→ pipeline runs Scout → real POIs appear on the map with scores → approve places → status
advances; refresh keeps the phase/stage via URL. `npx tsc --noEmit` clean for `src/`
(pre-existing `docs/ai-worflows/**` errors excluded); `npm test` green; Inngest dev run shows
the function + checkpoint.

### PHASE 2 — Setup completion + Build phase
Chronicler (RAG cited facts/features) + Lens (vision-verify) for S2; then Pathfinder (S3,
route on map), Loreweaver (S4, story), Riddlesmith ⇄ Proving Ground critic loop (S5) with the
real map-based **Step editor** replacing the SVG grid. Gates: route, story, steps.

### PHASE 3 — Polish phase
Atelier + Apparition media (S6) via the fal.ai gateway + `harvest.media` async jobs +
Cloudflare R2/Stream; Bazaar merchants (S7); Polyglot RO/EN (S8). Media gallery + approval.

### PHASE 4 — Ship phase + revise loop
Warden QA gate (S9), Final review + Pricing + Submit (S10); `revise.spec` selective re-runs
on edits; email/push HITL channels with signed tokens; autonomy selector wired.

### PHASE 5 — Guide (storyteller) mode + on-site test
The 3-tier guide fan-out, the on-site capture companion (`onsite_verified`), competitions/
payouts. Documented now; built last.

---

## Verification (end-to-end, per phase)
- **Build/types:** `npx tsc --noEmit` shows zero new `src/` errors (the 31 pre-existing
  `docs/ai-worflows/**` errors are unrelated WIP and excluded). `npm test` (vitest unit) green.
- **Pipeline:** run Inngest dev server; confirm `createGame` registers at `/api/inngest`,
  the Scout step runs, and the `places` checkpoint pauses/resumes on the gate event.
- **UX (manual, `npm run dev`):** dashboard → open a game → single-page workspace; the
  centered phase toolbar switches Setup/Build/Polish/Ship with the panel + map updating, no
  route navigation; Brief modal creates a game and lands in Setup; Scout populates real places
  on the map; Approve advances status; deep-link `?phase=&stage=` restores state.
- **Resumability:** start a game, let Scout run (or pause at the places gate), close the tab,
  reopen `/studio/games/[id]` → workspace rebuilds the exact stage + content from the DB;
  edit a place and close without an explicit save → the edit persisted; restart the dev/
  Inngest server mid-run → the pipeline replays from the last completed step, not from scratch.
- **Grounding spot-check:** every place card traces to a real OSM/Wikidata ref; no invented
  POIs (the Scout guardrail).

## Notes / open choices to confirm during build
- Status representation: widen the existing `text + CHECK` vs introduce a `pgEnum` (lean:
  widen CHECK to avoid an enum migration churn; revisit if the runtime needs the enum).
- New-Game as modal vs a thin `/studio/games/new` that immediately redirects into the
  workspace (both keep "work on one page"; modal preferred).
- Each UI component (toolbar confirmed = kokonutui; rail, gate bar, chat, cards) chosen
  with you at its step.
