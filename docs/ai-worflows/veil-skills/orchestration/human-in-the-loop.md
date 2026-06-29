# Veil — Human-in-the-Loop Review (Email & Notifications)

How a creator (or admin) reviews, gives feedback on, approves, or rejects a
scenario **from anywhere — email, push, or in-app** — to resolve a paused
checkpoint in the agent pipeline. This is the human side of the `waitForEvent`
gates in `orchestration/pipeline.ts`.

## 1. Flow

```mermaid
flowchart LR
  P[Pipeline pauses at checkpoint] --> RR[ReviewRequest built: summary + signed action links]
  RR --> CH[Send via email + push + in-app inbox]
  CH --> A{Creator decision}
  A -->|Approve| OK[verify token -> resume pipeline]
  A -->|Request changes + feedback| FB[capture feedback -> re-run affected agents]
  A -->|Reject| RJ[park / cancel the run]
  A -->|Open in Studio| ST[full editor]
  FB --> P
```

When `pauseForCreator(spec, gate)` fires, the pipeline emits a **ReviewRequest**
and waits for `veil/game.checkpoint.resolved`. Any channel that produces that
event resumes the run — so email, app, or Studio are interchangeable.

## 2. Channels
- **Email (primary for async/batch)** — actionable email with a summary card and
  Approve / Request-changes / Open-in-Studio buttons.
- **Push + in-app inbox** — same actions; deep-link to the review card.
- **Optional** — Slack / Telegram / WhatsApp for power users.
- All governed by the existing **preference center + consent** (notifications matrix).

## 3. What the reviewer sees (per gate, no Studio needed)
- **places** — candidate list + a **static map image** with markers + story-potential scores.
- **route** — ordered stops, total distance/time, a static map of the path, warnings.
- **story** — title, logline, per-stop beats.
- **steps** — each step's clue, answer, hints, and the playtest verdict.
- **ready/submit** — the QA report + a one-tap full preview link.

Each artifact is rendered to a compact, human-readable card (HTML email + app),
so review is possible on a phone in 30 seconds.

## 4. Actionable links — how Approve/Changes work safely
- Each button carries a **signed, single-use, expiring token** (HMAC/JWT) encoding
  `{ specId, gate, decision, nonce, exp }`. Clicking hits a verify endpoint that
  checks the signature + nonce + expiry, then emits `veil/game.checkpoint.resolved`.
- **Approve** → `decision:'approve'` → pipeline resumes.
- **Request changes** → opens a tiny hosted form (or reply-to-email) capturing
  free-text feedback → `decision:'changes', feedback`.
- **Reject** → `decision:'reject', reason` → run is parked/cancelled.
- **Reply-to-email path** — an inbound-parse webhook (Postmark/SendGrid) lets the
  creator literally reply `approve` or `changes: make step 3 easier`; the token is
  bound via the reply-to address so the reply maps to the right gate.

### Security rules (important)
- The **click/reply is the human action**; we never auto-approve from email *content*,
  and feedback text is treated as data (a note to agents), never as commands.
- Tokens are **single-use, short-lived (match the `waitForEvent` timeout), scoped to
  one gate+spec**, signed server-side; resolution is **idempotent** (a gate resolves once).
- **Money & publish never go through an email link.** Approving a *scenario* is fine;
  competition payouts, going-live, and admin publish stay in authenticated in-app/admin
  surfaces (consistent with platform rules). Email handles content review only.

## 5. Feedback → re-run (the loop)
`changes` feedback is parsed by a small **Feedback agent** (reuses Intake) into
structured edits/notes appended to `CreatorInputs.seedNotes` / step overrides, then
the pipeline **re-runs only the affected downstream agents** (edit a place → re-run
route + dependent steps). Repeats until `approve`.

## 6. Batch digest (the "10 ideas" case)
Instead of 10 separate pings, send **one digest** (configurable cadence): how many
games are `ready`, which are **paused and need you** (with per-game action links +
the one-line blocker), and running cost. Reminders fire if no action within *X*;
after the timeout the game **auto-parks** (never auto-approves) and is flagged.

## 7. Reliability
- Idempotent resolution; used/expired tokens show current status rather than erroring.
- `waitForEvent` timeout → auto-park + notify (no silent loss).
- Every decision is written to `GameSpec.checkpoints` (actor, action, feedback, at).
