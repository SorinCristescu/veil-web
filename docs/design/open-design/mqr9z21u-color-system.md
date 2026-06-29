# Veil — Color System & shadcn/ui Theme

Companion to `globals.css`. Defines the palette, how each color maps to a semantic role and a shadcn token, and how to wire it into a Next.js + shadcn/ui app. Supersedes the color section of `Veil_Brand_Identity.md`.

---

## ⚠️ Status colors — confirmed & one open

Your original spec listed success and warning both as `#ED4B9E` (a magenta-pink), which clashed with the pink-red error. Now resolved:

- **Error** = `#FD5B82` — confirmed.
- **Success** = `#06CF9F` — confirmed.
- **Warning** = `#E8973A` — _still a proposed amber_ (you haven't set it). It's distinct from error/success and from the Relic primary; give me a hex to lock it.

---

## Palette

<p align="center">
  <img src="data:image/png;base64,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" width="720" alt="Veil palette"/>
</p>

| Token           | Hex       | Role (your spec)                                                 |
| --------------- | --------- | ---------------------------------------------------------------- |
| **Relic**       | `#D9AC55` | Logo · **primary** · CTAs · focus/active states                  |
| **Ink**         | `#0A0B14` | Dark-theme background                                            |
| **Onyx**        | `#0E0E2C` | Overlays · shadows · headings · dark surfaces                    |
| **Dorian**      | `#ECF1F4` | Light-theme background · accent · hairlines · subtle backgrounds |
| **Slate**       | `#4A4A68` | Body text                                                        |
| **Light Slate** | `#8C8CA1` | Helper text · de-emphasized text                                 |
| **Peach**       | `#F3D9DA` | Accenting · illustrations                                        |
| **Error**       | `#FD5B82` | Destructive · error toasts                                       |
| **Success**     | `#06CF9F` | Success toasts                                                   |
| **Warning** \*  | `#E8973A` | Warning toasts (\* proposed)                                     |

---

## Semantic mapping

| Intent                          | Light theme           | Dark theme            |
| ------------------------------- | --------------------- | --------------------- |
| Background                      | **Relic `#D9AC55`**   | Ink `#0A0B14`         |
| Foreground / body               | Slate `#4A4A68`       | Dorian `#ECF1F4`      |
| Headings                        | Onyx `#0E0E2C`        | Dorian `#ECF1F4`      |
| Helper / de-emphasized          | Light Slate `#8C8CA1` | Light Slate `#8C8CA1` |
| Raised surface (card/popover)   | **Relic `#D9AC55`**   | Onyx `#0E0E2C`        |
| Primary / CTA / focus ring      | **Onyx `#0E0E2C`**    | Relic `#D9AC55`       |
| Hairlines / borders / subtle bg | **Relic @ 12%**       | Dorian @ ~12%         |
| Overlay (modals)                | Onyx @ 55%            | Ink @ 70%             |
| Illustration accent             | Peach `#F3D9DA`       | Peach `#F3D9DA`       |

> **Theme inversion.** Light theme is now a **Relic (gold) canvas with Onyx (dark) primary actions**; dark theme stays an **Ink canvas with Relic (gold) primary actions**. The logo uses **Onyx on light**, Mist/Dorian on dark.

**Text hierarchy** is three tiers: headings → **Onyx/Dorian**, body → **Slate/Dorian** (the default `foreground`), helper → **Light Slate** (the `muted-foreground`). Headings are wired via an `h1–h6 { color: var(--heading) }` base rule plus a `text-heading` utility.

---

## shadcn/ui token resolution

These are the values the theme assigns to standard shadcn tokens (the `@theme inline` block in `globals.css` exposes them as `bg-*`, `text-*`, `border-*` utilities).

| shadcn token                         | Light                   | Dark                    |
| ------------------------------------ | ----------------------- | ----------------------- |
| `--background` / `--foreground`      | **Relic** / Slate       | Ink / Dorian            |
| `--card` · `--popover`               | **Relic** / Slate       | Onyx / Dorian           |
| `--primary` · `--primary-foreground` | **Onyx / Dorian**       | Relic / Ink             |
| `--secondary`                        | `#E1E7EB` / Onyx        | `#1B1B33` / Dorian      |
| `--muted` · `--muted-foreground`     | `#E4E9ED` / Light Slate | `#17172B` / Light Slate |
| `--accent`                           | **Relic @ 12%** / Onyx  | Dorian @10% / Dorian    |
| `--destructive`                      | Error `#FD5B82`         | Error `#FD5B82`         |
| `--border` · `--input`               | **Relic @ 12%**         | Dorian @12–14%          |
| `--ring` (focus/active)              | **Onyx `#0E0E2C`**      | Relic `#D9AC55`         |

Plus non-standard brand tokens added for Veil: `--success`, `--warning`, `--error` (+ `-foreground`), `--heading`, `--overlay`, `--brand-relic/peach/onyx/ink`, and `--chart-1..5` / `--sidebar-*`.

---

## Setup (Next.js)

1. Init shadcn (any base color — we override it):
   ```bash
   npx shadcn@latest init
   ```
2. Replace the generated `app/globals.css` with the provided **`globals.css`** (or merge the `:root` / `.dark` / `@theme inline` blocks into yours).
3. Add a theme provider for the dark/light switch (e.g. `next-themes`), toggling the `.dark` class on `<html>`.
4. Add components as needed: `npx shadcn@latest add button card dialog sonner alert badge ...`.

> **Tailwind version.** `globals.css` targets **Tailwind v4 + current shadcn** (CSS-first, hex values, `color-mix` for subtle alpha lines). If your project is on **Tailwind v3 / classic shadcn**, use the HSL block at the bottom and keep the `tailwind.config` `hsl(var(--token))` mapping.

---

## Using the status colors

shadcn doesn't ship success/warning variants by default. Two easy patterns:

**Sonner toasts** — map tokens to the toast variants:

```tsx
<Toaster
  toastOptions={{
    classNames: {
      error: "bg-error text-error-foreground border-transparent",
      success: "bg-success text-success-foreground border-transparent",
      warning: "bg-warning text-warning-foreground border-transparent",
    },
  }}
/>
```

**Custom Alert variants** — extend the `alertVariants` cva with:

```ts
success: "bg-success/10 text-success border-success/30",
warning: "bg-warning/10 text-warning border-warning/30",
error:   "bg-error/10 text-error border-error/30",
```

(The `/10` and `/30` give the soft "notification card" tint over the surface.)

---

## ⚠️ Heads-up on the gold (Relic) light theme

The three changes are applied, but a Relic `#D9AC55` canvas has consequences worth deciding on:

1. **Body & helper text contrast.** On the gold background, **Onyx headings** are crisp (~9:1), but **Slate body** (`#4A4A68`) lands around **3.8:1 — below AA (4.5:1) for normal text**, and **Light Slate helper** (`#8C8CA1`) fails (~1.6:1). Recommend, on light, darkening the text ramp one step: **body → Onyx**, **helper → Slate**. Say the word and I'll set `--foreground: #0E0E2C` and `--muted-foreground: #4A4A68` in `:root`.
2. **Card == background.** `--card`, `--popover`, and `--background` are now all Relic, so raised surfaces won't separate from the page by color — they rely entirely on **border + shadow**. If you want visible elevation, give cards a slightly lighter/darker gold or keep white cards on the gold page.
3. **Hairlines now Relic @ 12% — but the page is also Relic.** `--border`, `--input`, and `--accent` are now a translucent Relic, as requested. Note that **a translucent-gold line over a solid-gold background is nearly invisible** — these hairlines will only show where they sit over a _non-Relic_ surface (e.g. a white card or a status card). If you want borders that visibly separate elements _on the gold canvas_, use a darker translucent tint instead (e.g. **Onyx @ ~12%**, `color-mix(in srgb, #0E0E2C 12%, transparent)`). `--secondary` and `--muted` are still cool grays — I can retone those to warm too.
4. **Sidebar** background is still white (not specified) — I can switch it to Relic to match the new surfaces.

## Accessibility notes

- **Primary buttons:** light = **Onyx** with **Dorian** text (strong); dark = **Relic** with **Ink** text (strong).
- **Destructive/status foregrounds are dark** (e.g. `#2B0B14`) because the status hues are mid-tone; dark text on them clears AA where white text would fail. Keep it that way for solid status fills.
- **Don't signal state by hue alone** — pair status colors with an icon or label (helps the pink error vs. green success distinction, and color-blind users).
- **Focus ring:** **Onyx** on light (visible on gold), **Relic** on dark (visible on Ink).

---

## Tailwind v3 / classic shadcn (HSL fallback)

If you're on Tailwind v3, drop this into `globals.css` instead and keep your `tailwind.config` color mapping that wraps these in `hsl(var(--token))`. (Alpha-based lines are flattened to solid approximations here.)

```css
:root {
  /* NOTE: light border/input/accent = Relic @ 12% (translucent in v4);
       solids here equal the Relic bg, i.e. invisible on the gold canvas. */
  --background: 40 63% 59%;
  --foreground: 240 17% 35%;
  --card: 40 63% 59%;
  --card-foreground: 240 17% 35%;
  --popover: 40 63% 59%;
  --popover-foreground: 240 17% 35%;
  --primary: 240 52% 11%;
  --primary-foreground: 203 27% 94%;
  --secondary: 204 20% 90%;
  --secondary-foreground: 240 52% 11%;
  --muted: 207 20% 91%;
  --muted-foreground: 240 10% 59%;
  --accent: 40 63% 59%;
  --accent-foreground: 240 52% 11%;
  --destructive: 346 98% 67%;
  --destructive-foreground: 343 59% 11%;
  --border: 40 63% 59%;
  --input: 40 63% 59%;
  --ring: 240 52% 11%;
  --radius: 0.625rem;
}

.dark {
  --background: 234 33% 6%;
  --foreground: 203 27% 94%;
  --card: 240 52% 11%;
  --card-foreground: 203 27% 94%;
  --popover: 240 52% 11%;
  --popover-foreground: 203 27% 94%;
  --primary: 40 63% 59%;
  --primary-foreground: 234 33% 6%;
  --secondary: 240 31% 15%;
  --secondary-foreground: 203 27% 94%;
  --muted: 240 30% 13%;
  --muted-foreground: 240 10% 59%;
  --accent: 233 12% 15%;
  --accent-foreground: 203 27% 94%;
  --destructive: 346 98% 67%;
  --destructive-foreground: 343 59% 11%;
  --border: 228 12% 16%;
  --input: 233 10% 18%;
  --ring: 40 63% 59%;
}
```

Status, heading, overlay, chart, and sidebar tokens from the v4 file can be added the same way if your config references them.
