# Build Phase — Route stage (S3) implementation blueprint

> Status: **prepared, not yet built.** Captures the creator's requirements for turning a
> pool of approved places into an ordered, routed sequence of steps with a dedicated
> starting point. Reuses the map tools already shipped in the Places stage.

## Goal
In **Setup → Places** the creator deliberately collects **more places than needed**. In
**Build → Route** they pick which places become **steps**, set a **starting point**, and
**order** the steps. The walking route + estimated duration/distance is drawn live and is
**orientative** (a guide, toggleable). Ordering is **deterministic**: the drawn line and
the estimate always follow the list order exactly.

## Core rules (from the creator)
1. **Route preview is orientative + toggleable.** A map control toggles the route line +
   time/distance on/off. *(Shipped in Places; the same `showRoute` toggle carries into Build.)*
2. **Steps are a subset of places.** Not every approved place is a step; the creator chooses
   which ones become steps in Build.
3. **Starting point is a separate object, not a place.**
   - It is **not** a tourist attraction — just where the game begins.
   - Its coordinates are set by **dropping a draggable marker** (distinct icon, e.g. a flag),
     and it can be dragged to adjust.
   - It must be a **different point** than the first step's place/marker (validate + warn).
4. **The starting point is pinned to the top of the list, always, and cannot be reordered.**
5. **The rest of the list is draggable.** Reordering the list = reordering the steps.
6. **On any reorder/move → deterministic auto-redraw.** The route line is recomputed through
   `start → step1 → step2 → …` in exact list order, and duration/distance re-estimated.

## Data model (GameSpec additions)
Add a `route` slice to `src/server/ai/spec.ts` (jsonb, no migration — `gameSpec` is `.catchall`):

```ts
export const routeSchema = z.object({
  startPoint: z
    .object({ coords: coord, label: z.string().default("Start") })
    .nullable()
    .default(null),
  stepIds: z.array(z.string()).default([]), // ordered place ids that ARE steps (order = sequence)
  distanceM: z.number().optional(),         // last estimated walk (persisted on approve)
  durationS: z.number().optional(),
});
// in gameSpecSchema:  route: routeSchema.default({ startPoint: null, stepIds: [] }),
```

Notes:
- **Order + membership both live in `stepIds`.** A place is a step iff its id is in `stepIds`;
  its index is its sequence number. This is the single source of truth for ordering.
- `startPoint` is intentionally **outside** `places[]` (it is not a POI, has no dossier/refs).
- `places[]` is unchanged — Build reads the approved pool and projects the chosen subset.

## Status / gate
- Stage statuses already exist: `routing` / `route_review`.
- Gate: **Approve route** → persists `route.distanceM/durationS` + ordered `stepIds`, advances
  `status → story`. (Existing `GateBar` + a `approveRoute` server action.)

## UI — Build/Route panel (left) + map (right)
### Left: ordered, draggable step list
- **Pinned top (non-draggable): Starting point row.**
  - If unset → a "Set starting point" prompt → drop a draggable **flag** marker on the map to
    set coords. Once set, the row shows the label (editable) + coords; the marker stays draggable.
- **Below: the steps, in order**, each with a **drag handle**; dragging reorders → persists →
  recomputes route. Numbered to match the map.
- **Choosing steps:** an "Available places" affordance (the approved pool not yet steps) with a
  "+ Add as step" toggle; removing a step returns it to the pool. (Membership = add/remove from
  `stepIds`.)

### Right: map (reuses the shipped `WorkspaceMap` tools)
- All approved place markers; **step markers numbered** in `stepIds` order.
- **Starting point** rendered with a distinct flag marker, draggable (sets `route.startPoint.coords`).
- **Route line** through `start → steps…` with the duration/distance chip; the **route toggle**
  shows/hides it.
- Validation: if `startPoint` is within ~30 m of the first step, show a warning ("start should
  differ from the first stop").

## Deterministic route computation
`points = [startPoint.coords, ...stepIds.map(id => place(id).coords)]` →
`walkingRoute(points)` (already built: Mapbox Directions `walking`, ordered, street-snapped,
returns geometry + distance + duration). Recompute on every reorder / step add-remove /
start-point move. No optimization/reordering by the system — the **creator's list order is law**
(matches "deterministic"). An optional Pathfinder "suggest order" (nearest-neighbour) can seed an
initial order, but never overrides the creator.

## Server actions (new, `…/games/[id]/actions.ts`)
- `setStartPoint(gameId, coords, label?)` → writes `route.startPoint`.
- `moveStartPoint(gameId, coords)` → updates `route.startPoint.coords` (drag).
- `toggleStep(gameId, placeId)` → add/remove `placeId` in `stepIds` (append on add).
- `reorderSteps(gameId, stepIds)` → persist new order (the drag result).
- `approveRoute(gameId)` → persist distance/duration, `setStage("story","story")`, checkpoint,
  emit the resume event.

## Components to build / extract
- **Extract `<WorkspaceMap>`** from `creation-workspace.tsx` so Places and Build share: markers,
  route line + toggle + chip, draggable pins, drop-a-pin, controls. Props: `markers`, `route`,
  `startPoint`, `onMovePlace`, `onMoveStart`, `allowAddPlaces`, etc.
- **Draggable list** — component decision to confirm with the creator:
  - **Recommended:** `@dnd-kit/core` + `@dnd-kit/sortable` (accessible, pointer+keyboard,
    React 19-ready) with the **start row excluded from the sortable context** (pinned).
  - Alternatives: native HTML5 drag (no dep, less smooth) or `framer-motion` Reorder.
- **Flag marker** asset for the starting point (distinct from the gold Veil pin).

## Reuse already shipped (Places stage)
- Route line + walk-time chip + **route toggle** (done).
- **Drop-a-pin** (becomes "set starting point" with a flag icon + start semantics).
- **Draggable markers** (move) — same mechanism for the start point and any manual step.
- **Numbered / branded markers**, isolate-fixed z-index, night-true colors.

## Open decisions to confirm at build time
1. Draggable-list library (dnd-kit recommended).
2. Does Build allow **adding new places** (drop-a-pin / landmarks) mid-route? If yes, gate behind
   the `revise.spec` flow (new place → research → re-route) per the pipeline design.
3. Should `endPoint` be supported too (game finish ≠ last step)? `briefSchema` already reserves
   `startPoint`/`endPoint`; mirror the start-point UX if wanted.
