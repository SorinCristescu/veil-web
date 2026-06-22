# Outdoor AR Escape-Game Marketplace — System Architecture & Tech Stack

_Working title: use a codename until brand is locked. This document covers system design, the recommended stack, and concrete integration plans for geolocation, geofencing, augmented reality, real-time multiplayer, payments, and the AI content pipeline._

---

## 1. Product surfaces

| Surface                     | Audience                         | Tech                                                    | Primary jobs                                                                                             |
| --------------------------- | -------------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| **Player app**              | Players, tourists                | React Native + Expo (custom dev client)                 | Play games, AR discovery, geofenced steps, timer, multiplayer, city-guide mode, merchant offers          |
| **Creator + Admin web app** | Content creators, platform staff | Next.js (App Router)                                    | AI-assisted game builder, map/step authoring, pricing & bundles, submission/approval workflow, analytics |
| **Backend / API**           | Both surfaces                    | Node/TypeScript services + Postgres/PostGIS (or Convex) | Server-authoritative game state, timing, leaderboards, payments, geospatial queries                      |
| **Merchant portal**         | Local businesses                 | Next.js (sub-app)                                       | Manage offers, sponsored clues, redemption codes, performance dashboard                                  |

The most important architectural principle for the whole system: **the server is the source of truth for time, location validation, and progression.** The mobile client is a presentation and sensor layer that _proposes_ events; the backend _decides_ whether a step is complete. This is non-negotiable because money (competitions, leaderboards) rides on the integrity of the timer and the "you were physically at the right spot" check.

---

## 2. High-level architecture

```mermaid
flowchart TB
  subgraph Client
    RN[React Native / Expo player app]
    WEB[Next.js creator + admin web]
    MER[Merchant portal]
  end

  subgraph Edge
    CDN[CDN / Edge cache - map tiles, AR assets, images]
    GW[API gateway / BFF]
  end

  subgraph Core["Core backend (TypeScript)"]
    GAME[Game session + timer service - authoritative]
    GEO[Geo service - PostGIS proximity + geofence eval]
    RT[Realtime / multiplayer - WebSocket]
    LB[Leaderboard service]
    PAY[Payments + payouts - Stripe Connect]
    MERS[Merchant + offers service]
    AIB[AI content builder service]
    MOD[Moderation + approval workflow]
  end

  subgraph Data
    PG[(Postgres + PostGIS)]
    REDIS[(Redis - sessions, locks, leaderboards)]
    OBJ[(Object storage - 3D/AR assets, audio, images)]
    SEARCH[(Search - games, POIs)]
  end

  subgraph External
    MAPS[Map tiles + Places - Mapbox / Google]
    ARVPS[AR localization - ARCore Geospatial / Lightship VPS]
    LLM[LLM API - Claude]
    PUSH[Push - Expo / FCM / APNs]
  end

  RN --> GW
  WEB --> GW
  MER --> GW
  GW --> GAME & GEO & RT & LB & PAY & MERS & AIB & MOD
  RN -. AR localize .-> ARVPS
  RN -. tiles .-> MAPS
  RN -. assets .-> CDN
  GAME --> PG & REDIS
  GEO --> PG
  LB --> REDIS
  PAY --> PG
  AIB --> LLM & MAPS
  Core --> OBJ & SEARCH
  GAME --> PUSH
```

---

## 3. Recommended tech stack

**Mobile (player app)** — React Native via **Expo with a custom dev client / EAS Build**. You need native modules (camera, AR, background location, push), so you cannot stay on Expo Go; you run `expo prebuild` and build with EAS. Core libraries:

- `expo-location` + `expo-task-manager` — foreground/background location and geofencing.
- `expo-sensors` — magnetometer/accelerometer/gyroscope for heading and orientation (AR fallback path).
- `expo-camera` — camera feed.
- `expo-notifications` — push + geofence-triggered local notifications.
- **Maps:** `@rnmapbox/maps` (Mapbox) or react-native-maps with Google. Mapbox is usually cheaper at scale and gives more control over custom styling/offline tiles.
- **AR:** see §6 — `@reactvision/react-viro` (ViroReact) for the RN-native path, or a native module bridging ARCore Geospatial / Niantic Lightship for high-fidelity world-anchored AR.
- State/data: TanStack Query + Zustand; or the Convex client if you choose Convex.

**Web (creator + admin + merchant)** — **Next.js (App Router)** + TypeScript + Tailwind + shadcn/ui (your existing toolkit). Server Actions / Route Handlers for the BFF layer, server components for dashboards. Map authoring uses Mapbox GL JS.

**Backend** — TypeScript everywhere. Two viable shapes:

- **Option A (recommended for control + geospatial): Postgres + PostGIS** as the system of record, with a Node service layer (NestJS or a thin Fastify/tRPC stack). PostGIS gives you first-class geospatial queries ("nearest 20 POIs", "is point within geofence polygon", "merchants within 300 m of paused step") which are central to this product. Redis for sessions, distributed locks (timer integrity), and sorted-set leaderboards. Realtime via a managed WebSocket layer (Ably / Pusher) or self-hosted Socket.IO.
- **Option B (fastest to ship realtime/multiplayer): Convex** (which you already know). Convex gives reactive queries, realtime sync, and serverless functions out of the box — excellent for multiplayer state and live leaderboards. Trade-off: geospatial is weaker than PostGIS, so you'd precompute proximity or run a small companion PostGIS service for the merchant/POI queries.

A pragmatic hybrid many teams land on: **Convex (or Supabase) for app data + realtime, plus a dedicated PostGIS instance for geospatial.** Supabase is a strong middle option — managed Postgres _with_ PostGIS, auth, realtime, and storage in one.

**Auth** — Clerk (you've used it) or Supabase Auth. Need social login, and an org/role model (player, creator, admin, merchant).

**Payments** — **Stripe + Stripe Connect** (see §7).

**AI** — Claude API for the content-builder (story generation, riddle drafting, solvability checks), grounded with a POI/landmark knowledge base.

**Infra** — Containerized services on a managed platform (Fly.io / Render early; AWS ECS/GCP later). Object storage (S3/R2) + CDN for AR assets and audio. Observability: Sentry + OpenTelemetry + a logs/metrics stack.

---

## 4. Core data model (essentials)

- **Game** → ordered **Steps**; each Step has a **target geofence** (center + radius or polygon), an **answer spec** (text/multiple-choice/QR/photo), **clues/hints**, **AR content references**, and **unlock rules**.
- **GameSession** (per player or per team) → **StepAttempts** with server timestamps (`step_started_at`, `step_completed_at`), accumulated time, pause windows.
- **Team** → members, shared session, role (captain).
- **POI / Landmark** (geometry, history, media) — feeds both gameplay and city-guide mode.
- **Merchant** → **Offers** (geofence, schedule/happy-hour, reward type) + **Redemptions**.
- **Competition** → entry fee, prize structure, window, **Entries**, escrow + payout records.
- **LeaderboardEntry** — `game_id`, `session_id`, `total_time_ms`, integrity flags.
- **CreatorPayout / PrizePayout** — Stripe Connect transfer records.

Geometry columns are PostGIS `geography(Point)` / `geography(Polygon)` with GiST indexes so proximity and containment queries stay fast at city scale.

---

## 5. Geolocation & geofencing — concrete plan

### 5.1 What the platform's geofencing actually needs to do

1. Know when a player physically reaches a step's target zone.
2. Trigger AR content and "you're here" UI on arrival.
3. Surface nearby merchant offers when a player pauses between steps.
4. Resist GPS spoofing for paid competitions.

### 5.2 The hard iOS constraint you must design around

iOS (CoreLocation, which `expo-location` wraps) lets an app **monitor at most 20 geofence regions simultaneously**. A city game with dozens or hundreds of POIs cannot register them all. The standard pattern:

- Only the **current step's target** (and maybe the next 1–2) needs a true OS-level geofence at any moment. A linear escape game unlocks one step at a time, so this fits the 20-region budget comfortably.
- For _ambient_ features (nearby merchant offers across the whole city), don't use OS geofences. Instead, run **continuous foreground location updates** while the app is active and do **server-side proximity queries in PostGIS** ("offers within 300 m of my current point"), or maintain a rotating client-side set of the nearest N regions.

### 5.3 Foreground vs background

- During an **active step**, the player has the app open → use high-accuracy **foreground** location (`Accuracy.BestForNavigation`) plus the OS geofence on the target as a battery-friendly trigger.
- **Background** geofencing (`Location.startGeofencingAsync` + a TaskManager task) is for re-engagement notifications and for catching arrival if the player backgrounds the app. Requires "Always" location permission on iOS and a foreground service notification on Android — disclose this clearly in onboarding and store listings or you'll fail review.

### 5.4 Accuracy & the "right spot" check

Consumer GPS is accurate to roughly 5–20 m in open sky and far worse in dense urban "canyons" (exactly where your statues and old buildings are). Design for this:

- Geofence **radius of completion** ≈ 20–30 m, not 5 m, or players will be stuck standing on the spot with the app refusing to unlock.
- Combine signals: GPS proximity **plus** the actual answer (riddle solved) **plus**, for AR steps, a successful **AR localization** at the landmark (VPS match is far more precise than GPS — see §6) as the real proof of presence.
- Show players a live distance/"warmer–colder" indicator so the experience degrades gracefully when GPS is noisy.

### 5.5 Server-authoritative timer (the integrity core)

```
POST /sessions/{id}/steps/{n}/start   -> server records step_started_at (server clock), returns step payload
POST /sessions/{id}/steps/{n}/submit  -> body: answer + last known GPS fix + (optional) AR-localization token
        server validates:
          - answer correct?
          - reported location inside target geofence (server recomputes with PostGIS)?
          - elapsed = now - step_started_at (server clock, never trust client clock)
          - sanity: minimum plausible travel time vs previous step location
        -> on success: step_completed_at set, next step unlocked, time accrued
```

The client never computes or submits its own elapsed time. Pauses are only allowed _between_ steps and are recorded as server-side pause windows excluded from accrued time.

### 5.6 Anti-cheat for paid competitions

Because prize money is involved, layer defenses (and accept that none is perfect):

- **Mock-location / fake-GPS detection:** Android exposes `isMock` on location fixes; flag and reject. iOS is harder — lean more on AR-localization proof there.
- **AR localization as presence proof:** a successful VPS match against the real landmark is hard to fake remotely.
- **Plausibility checks:** server rejects step completions that imply teleportation (distance/time between consecutive fixes exceeds human/transit speed).
- **Device + behavioral signals:** one active session per account/device for ranked play; rate-limit; review anomalous leaderboard entries before paying out.
- **Manual review gate** on prize winners before money moves.

---

## 6. Augmented reality — options and recommendation

This is the highest-risk, highest-differentiation part of the build, so be deliberate. There are three meaningfully different fidelity tiers.

### 6.1 Tier 1 — Sensor-anchored AR (GPS + compass + camera)

Render 3D characters/hints as an overlay on the camera feed, positioned by GPS bearing/distance and device heading. Buildable directly in React Native with `expo-camera` + `expo-gl` + `three.js` (or `expo-three`), plus `expo-sensors` for heading.

- **Pros:** pure RN, cross-platform, no per-call cost, works anywhere with GPS.
- **Cons:** content "floats" and drifts; compass is jittery near steel/buildings; not convincingly anchored to a specific statue. Fine for "a ghost is roughly over there", weak for "the character is standing on that fountain".

### 6.2 Tier 2 — Markerless surface AR (ARKit / ARCore via ViroReact)

Use **ViroReact** (`@reactvision/react-viro`, the maintained community fork) to place objects on detected planes/surfaces relative to the player. Works with Expo via the custom dev client.

- **Pros:** stays in the RN/Expo world; solid object placement, occlusion-ish, animations; good for "place this character on the ground in front of you".
- **Cons:** not _world-anchored_ — content is relative to the session, not pinned to a real landmark across users/sessions. Multiplayer co-location needs extra work.

### 6.3 Tier 3 — World-anchored AR with Visual Positioning (the "Pokémon GO" tier)

Pin content to a precise real-world latitude/longitude/altitude (or to a scanned landmark) so it appears in the same place for everyone, with centimeter-to-sub-meter accuracy. Two providers:

- **Google ARCore Geospatial API** — anchors content by lat/long/altitude using Google's VPS built from Street View; it is **cross-platform across Android and iOS**, the API itself is free to use (you pay for the underlying Maps/3D-tiles usage), and VPS coverage spans **80+ countries**. Strong fit for a city game because you can place anchors at known landmarks _without physically scanning them first_. Caveat: richest tooling (Geospatial Creator) is Unity-based, and it requires ARCore-capable devices.
- **Niantic's VPS** (formerly Lightship ARDK, now under **Niantic Spatial**) — centimeter-level localization anchored to "Wayspots", purpose-built for location-based AR games, with built-in multiplayer co-localization. Also **Unity-centric**, and depends on a location being VPS-activated/scanned.

Both Tier-3 options are Unity-first. To use them in a React-Native app you either (a) ship the AR scenes as an embedded **Unity-as-a-Library** module bridged into RN (significant but proven), or (b) use **WebAR** (8th Wall / WebXR via AR.js) inside a WebView for geo-anchored AR without Unity, at lower fidelity.

### 6.4 Recommendation

**Phase the AR.** Ship the MVP on **Tier 1/Tier 2 (ViroReact + sensor overlay)** so AR is a fun discovery layer without blocking launch. Reserve **Tier 3 (ARCore Geospatial)** for flagship "wow" steps at marquee landmarks once you have content density and revenue — introduced city-by-city where coverage is good. Treat AR as an enhancement to the core loop (navigate → solve → unlock), never a hard dependency: every AR step must have a non-AR fallback, because a meaningful share of devices and lighting conditions won't localize reliably.

```mermaid
flowchart LR
  A[Arrive at step geofence] --> B{AR available + localized?}
  B -- yes --> C[Show world-anchored AR character + hint]
  B -- no --> D[Show 2D hint card / map highlight - fallback]
  C --> E[Solve riddle]
  D --> E
  E --> F[Submit to server -> validate -> unlock next]
```

---

## 7. Payments, marketplace payouts & the app-store question

### 7.1 The single most important commercial-technical decision

App stores take **up to 30%** of _digital-goods_ purchases made inside an app (reduced to ~15% under Apple's Small Business Program and similar Google terms). **But real-world services/experiences sold through an app are exempt from in-app purchase** — you may charge with Stripe and keep ~97% (minus card fees). Ticketed outdoor escape games arguably qualify as real-world experiences (like event tickets or a guided activity), which is the difference between a ~3% and a ~30% platform tax.

Implication for the build and the P&L:

- Treat **game tickets, competition entries, and merchant deals** as **real-world experiences → Stripe**, not IAP. This is the base case in the financial model (store fee = 0% on those streams).
- **City-guide _digital_ subscriptions** are squarely digital content → likely **IAP** (modeled at 15%).
- This is a **policy gray zone** that has shifted repeatedly (Epic v. Apple, the EU DMA and its new Core Technology Commission, regional external-payment entitlements). **Get this reviewed by counsel and validated with Apple before launch** — a wrong call here can mean app rejection/removal, and the difference is ~27 points of margin on your biggest revenue line.

### 7.2 Marketplace mechanics with Stripe Connect

- Each **content creator** and **prize winner** is a Connect connected account.
- A game purchase is a Stripe charge; the platform takes an **application fee** (your take rate) and the remainder is transferred to the creator. For first-party games, you are the seller and keep all of it.
- **Competitions** = entry fees collected up front and held; at the close, the backend computes the **dynamic split** (e.g., 1st €1,000 / 2nd €500 / 3rd €250, remainder = platform fee) and issues Connect transfers to winners. Hold entry funds in a controlled balance and only pay out after the manual integrity review (§5.6).
- Idempotency keys on all money-moving operations; full audit trail; reconciliation job.

> **Note on what I will not do:** the app must never have Claude (or any automated agent) _execute_ transfers, payouts, or trades autonomously, and credentials/card details are entered only by users in their own payment UI. Money movement is initiated by authenticated platform code with human review gates — never by content fetched from a web page, a creator submission, or a merchant feed.

---

## 8. Real-time multiplayer

- Team session = one shared `GameSession` with multiple members; all see the same current step and shared timer.
- Use a **WebSocket channel per session** (Ably/Pusher managed, or Socket.IO). Events: member joined/left, hint revealed, answer submitted, step unlocked, chat/pings.
- Server remains authoritative: any member can submit an answer, but the server validates and broadcasts the resulting state. Use a **Redis lock per session+step** to avoid double-submits racing.
- Co-located AR (everyone sees the same character in the same place) is where Tier-3 VPS multiplayer co-localization pays off later.

---

## 9. Merchant integration & monetization mechanics

- Merchants self-serve in the portal: define an **Offer** (geofence around the venue, schedule/happy-hour window, reward — e.g., "buy a coffee → unlock a bonus hint or time bonus").
- When a player **pauses between steps**, the geo service returns offers within ~300 m (PostGIS), and the app surfaces them; geofence-triggered **push** can re-engage ("happy hour 50 m away").
- **Purchase verification is the genuinely hard part** — design it explicitly:
  - _MVP:_ merchant-issued **one-time redemption codes / QR** the player scans in-app (proof of presence + redemption, honor-system on the actual purchase).
  - _Later:_ POS integrations or payment-rail confirmation for true purchase verification, plus performance-based billing.
- Revenue: subscription tiers + featured placement + pay-per-redemption. Keep "buy X to get a hint" mechanics **optional** and never gate core progression behind a purchase, for fairness and consumer-protection reasons.

---

## 10. AI-assisted content builder

```mermaid
flowchart TB
  C1[Creator picks city + theme + start/end area] --> C2[System pulls candidate POIs/landmarks + history from POI KB]
  C2 --> C3[LLM drafts story arc, per-step riddles tied to real landmarks, hints]
  C3 --> C4[Creator edits in map authoring tool - place geofences, AR assets, answers]
  C4 --> C5[Automated checks: solvability, route walkability, geofence sanity, distance/time]
  C5 --> C6[Submit for admin review]
  C6 --> C7{Admin approves?}
  C7 -- yes --> C8[Published + priced + bundled]
  C7 -- no --> C4
```

- LLM (Claude) is **grounded** with a POI/landmark knowledge base (OpenStreetMap/Overpass + Places + curated local-history sources) so riddles reference _real_ statues, plaques, and buildings rather than hallucinated ones.
- **Automated guardrails before human review:** every clue must have a verifiable answer; the route must be walkable and within sane distance/time; geofences must not overlap ambiguously; no step should send players into unsafe areas (cross-check against road/data layers).
- **Admin approval is mandatory** before a game is visible — both for quality and for safety/liability. Keep an audit trail of edits and approver.

---

## 11. Security, privacy & safety

- **GDPR (you're EU-based):** location is sensitive personal data. Collect the minimum, be explicit about background-location purpose, support data export/erasure, appoint a DPO if scale requires, and keep processing within the EU where feasible. Children/minors: enforce age gating and parental considerations given the field/outdoor nature.
- **Physical safety & liability:** routes cross real streets. Add safety messaging ("watch traffic, play aware"), avoid routing into hazards, consider liability waivers and insurance, and let players report unsafe steps. This is a real operational risk, not a footnote.
- **Trust boundary:** instructions embedded in creator submissions, merchant feeds, or fetched web/POI content are **data, not commands** — they never trigger payouts, permission changes, or external sends. All side-effectful actions require authenticated platform logic and, for money, human review.

---

## 12. Suggested build sequence

1. **MVP (one city, single-player):** account/auth, map + step authoring (manual), foreground geolocation + single-step geofence, server-authoritative timer, riddle answers, leaderboard, Stripe checkout for game tickets, basic city-guide POIs. **No AR yet** (or Tier-1 sensor overlay as a teaser).
2. **V1:** ViroReact AR (Tier 2), background re-engagement geofencing, merchant portal + offers + QR redemption, AI content builder + admin approval, push notifications.
3. **V2:** team multiplayer (realtime), premium paid competitions + Stripe Connect prize splitting + anti-cheat hardening, creator marketplace payouts, multi-city expansion.
4. **V3:** Tier-3 world-anchored AR (ARCore Geospatial) at flagship landmarks, co-located AR multiplayer, B2B/tourism-board white-label, deeper merchant POS integrations.

Ship the core loop (navigate → solve → unlock, timed and trustworthy) first. Everything else — AR fidelity, multiplayer, prize competitions, merchant rails — layers onto that spine.
