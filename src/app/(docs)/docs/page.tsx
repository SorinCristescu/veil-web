import { Compass, Hammer, Sparkles, Rocket, MapPin, BookText, Library, type LucideIcon } from "lucide-react";
import { DashCard, Grid2, PageHead } from "@/components/dashboard/widgets";

type Doc = { icon: LucideIcon; title: string; body: string };

const PHASES: Doc[] = [
  {
    icon: Compass,
    title: "Setup",
    body: "Write a brief (city, theme, audience, mode), then scout real places, curate them on the map, and research cited facts for each. The shared core for both games and guides.",
  },
  {
    icon: Hammer,
    title: "Build",
    body: "Game mode only. Choose which researched places become steps, set a starting point, and order them into a walking route. Then write the story and the step puzzles.",
  },
  {
    icon: Sparkles,
    title: "Polish",
    body: "Generate media (images, voice, AR), attach local merchants with indirect hints, and localize to RO/EN.",
  },
  {
    icon: Rocket,
    title: "Ship",
    body: "Run QA (safety, accessibility, facts), set pricing, and submit for admin review and publishing.",
  },
];

const CONCEPTS: Doc[] = [
  {
    icon: BookText,
    title: "Game vs City guide",
    body: "A game is a sequenced set of steps and puzzles along a route. A city guide is an unordered, cited collection of places — no steps, no route — that you keep growing and re-publish over time.",
  },
  {
    icon: Library,
    title: "Shared knowledge base",
    body: "Each real place is researched once and cached (keyed by its OSM/Wikidata id). Every later game or guide reuses those cited facts instantly — so a 1000-place guide mostly comes from cache.",
  },
  {
    icon: MapPin,
    title: "Living place pool",
    body: "Add, remove, and research places any time — even after approving. Research only ever runs on places that aren't researched yet. Only places already turned into steps are locked from edits.",
  },
];

const MAP_TIPS = [
  "Theme toggle — switch the map between night and day.",
  "Landmarks — surface real OSM attractions in view; click a + pin to add one.",
  "Drop a pin — place your own spot, then drag to move, rename, or delete it.",
  "Route — toggle the orientative walking route with on-foot time & distance.",
];

export default function DocsPage() {
  return (
    <>
      <PageHead
        eyebrow="Help & docs"
        title="How Veil creation works"
        subtitle="A quick reference for building games and city guides."
      />

      <DashCard title="The four phases" className="mb-[18px]">
        <Grid2>
          {PHASES.map((d) => (
            <DocRow key={d.title} {...d} />
          ))}
        </Grid2>
      </DashCard>

      <DashCard title="Key concepts" className="mb-[18px]">
        <Grid2>
          {CONCEPTS.map((d) => (
            <DocRow key={d.title} {...d} />
          ))}
        </Grid2>
      </DashCard>

      <DashCard title="Map tools (Places stage)">
        <ul className="space-y-2">
          {MAP_TIPS.map((t) => (
            <li key={t} className="flex items-start gap-2.5 text-sm text-muted-foreground">
              <span className="mt-1.5 inline-block size-1.5 shrink-0 rounded-full bg-primary" />
              <span>{t}</span>
            </li>
          ))}
        </ul>
      </DashCard>
    </>
  );
}

function DocRow({ icon: Icon, title, body }: Doc) {
  return (
    <div className="flex gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <div className="font-serif text-heading">{title}</div>
        <p className="mt-0.5 text-sm text-muted-foreground">{body}</p>
      </div>
    </div>
  );
}
