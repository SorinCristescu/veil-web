"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { HelpCircle, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Sheet, SheetTrigger, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter, SheetClose,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { createGameFromBrief } from "@/app/(studio)/studio/games/actions";

type Audience = "family" | "adults" | "tourists" | "locals";

// Deferred brief inputs — collected later, at the phase/agent that actually reads
// them, not here. Sent as safe defaults so the Brief validates and the Location
// Scout (the only agent that runs now) has everything it needs:
//   difficulty        → Build · Steps   (Puzzle Designer + Playtester)
//   targetDurationMin → Build · Route   (Route Planner)
//   languages         → Polish · Localize (Localizer)
const DEFERRED_DEFAULTS = {
  difficulty: 3,
  targetDurationMin: 90,
  languages: ["ro", "en"] as ("ro" | "en")[],
};

export function NewGameSheet({ cities }: { cities: Array<{ id: string; name: string }> }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [showRefine, setShowRefine] = useState(false);

  // form state — only what the Location Scout reads to find + select real places
  const [mode, setMode] = useState<"game" | "guide">("game");
  const [title, setTitle] = useState("");
  const [cityId, setCityId] = useState("");
  const [neighbourhood, setNeighbourhood] = useState("");
  const [radiusM, setRadiusM] = useState("");
  const [theme, setTheme] = useState("");
  const [audience, setAudience] = useState<Audience>("tourists");
  const [targetSteps, setTargetSteps] = useState(6);
  const [mustInclude, setMustInclude] = useState("");
  const [avoid, setAvoid] = useState("");

  const cityName = cities.find((c) => c.id === cityId)?.name ?? "";
  // Required to ground the Location Scout: where to search + the story lens.
  const canSubmit = !!cityId && theme.trim().length > 0;

  function submit() {
    setError(null);
    if (!cityId) return setError("Pick a city");
    if (!theme.trim()) return setError("Theme is required");
    startTransition(async () => {
      const res = await createGameFromBrief({
        mode,
        cityId,
        cityName,
        title,
        neighbourhood,
        radiusM: radiusM ? Number(radiusM) : undefined,
        theme,
        audience,
        targetSteps,
        mustInclude: mustInclude ? mustInclude.split(",").map((s) => s.trim()).filter(Boolean) : undefined,
        avoid: avoid ? avoid.split(",").map((s) => s.trim()).filter(Boolean) : undefined,
        ...DEFERRED_DEFAULTS,
      });
      if (res.ok) {
        setOpen(false);
        router.push(`/studio/games/${res.gameId}?phase=setup&stage=places`);
      } else {
        setError(res.error);
      }
    });
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button>
          <Plus /> New game
        </Button>
      </SheetTrigger>
      <SheetContent className="dash-grotesk flex w-full flex-col gap-0 overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>New game brief</SheetTitle>
          <SheetDescription>
            Just enough for the crew to find real places. You&apos;ll shape the route, story, and difficulty later —
            each at the step where it matters.
          </SheetDescription>
        </SheetHeader>

        <TooltipProvider delayDuration={150}>
        <div className="flex flex-col gap-4 px-4 pb-4">
          <Field
            label="What are you building?"
            hint="Game = ordered steps & puzzles along a route. City guide = an unordered collection of cited places, with no route or time limit."
          >
            <div className="grid grid-cols-2 gap-2">
              <ModeOption
                label="Game"
                desc="Sequenced steps & puzzles along a route"
                on={mode === "game"}
                onClick={() => setMode("game")}
              />
              <ModeOption
                label="City guide"
                desc="An unordered collection of cited places"
                on={mode === "guide"}
                onClick={() => setMode("guide")}
              />
            </div>
          </Field>

          <Field
            label="Working title"
            hint="A name just for you to find this game in your dashboard — you can rename it anytime. Leave blank and the AI drafts one from the story. e.g. “The Spy Who Stayed”."
          >
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Optional" />
          </Field>

          <Field
            label="City *"
            hint="Where the game is played. Sets the real map the AI searches for genuine landmarks. e.g. București."
          >
            <Select value={cityId} onValueChange={setCityId}>
              <SelectTrigger><SelectValue placeholder="Select a city" /></SelectTrigger>
              <SelectContent>
                {cities.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>

          <div className="grid grid-cols-[1fr_120px] gap-3">
            <Field
              label="Neighbourhood / area"
              hint="Centres the place search here. Leave blank to search around the city centre instead."
            >
              <Input value={neighbourhood} onChange={(e) => setNeighbourhood(e.target.value)} placeholder="e.g. Lipscani" />
            </Field>
            <Field
              label="Radius (m)"
              hint="How far around the area (or city centre) to look for real places. Ranges 200m–3km; defaults to 800m."
            >
              <Input type="number" value={radiusM} onChange={(e) => setRadiusM(e.target.value)} placeholder="800" />
            </Field>
          </div>

          <Field
            label="Theme *"
            hint="The lens the AI uses to pick which real nearby places fit your story — it ranks them by story potential for this theme. It never invents places, so theme and area should match. e.g. “Cold-War espionage”, “medieval legends”, “Belle Époque scandals”."
          >
            <Input value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="Cold-War espionage" />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field
              label="Audience"
              hint="Shifts which places the scout selects, and the tone the game is later written in (family, adults, tourists, or locals)."
            >
              <Select value={audience} onValueChange={(v) => setAudience(v as Audience)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="family">Family</SelectItem>
                  <SelectItem value="adults">Adults</SelectItem>
                  <SelectItem value="tourists">Tourists</SelectItem>
                  <SelectItem value="locals">Locals</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            {mode === "game" ? (
              <Field
                label="Target steps"
                hint="Roughly how many stops the game should have. The scout fetches about twice this many real candidates so you can pick the best. e.g. 6 stops ≈ a 60–90 min walk."
              >
                <Input type="number" value={targetSteps} onChange={(e) => setTargetSteps(Number(e.target.value) || 6)} />
              </Field>
            ) : null}
          </div>

          {mode === "guide" ? (
            <p className="rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              A guide is an unordered collection — no steps, route, or time limit. Scout places, research them, and keep
              adding more whenever you like.
            </p>
          ) : null}

          <button
            type="button"
            onClick={() => setShowRefine((v) => !v)}
            className="text-left text-sm font-medium text-primary"
          >
            {showRefine ? "− Hide place hints" : "+ Place hints (must-include, avoid)"}
          </button>

          {showRefine ? (
            <div className="flex flex-col gap-4 border-l-2 border-border pl-4">
              <Field
                label="Must-include (comma-separated)"
                hint="Real places to keep if the scout finds them nearby. Use exact names. e.g. Stavropoleos Monastery, CEC Palace, Cărturești Carusel."
              ><Input value={mustInclude} onChange={(e) => setMustInclude(e.target.value)} placeholder="Stavropoleos, CEC Palace" /></Field>
              <Field
                label="Avoid (comma-separated)"
                hint="Things to steer away from — place types, hazards, or areas. e.g. stairs, bars, busy road crossings, nightlife strips."
              ><Input value={avoid} onChange={(e) => setAvoid(e.target.value)} placeholder="stairs, bars" /></Field>
            </div>
          ) : null}

          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>
        </TooltipProvider>

        <SheetFooter>
          <Button onClick={submit} disabled={pending || !canSubmit}>{pending ? "Creating…" : "Draft with AI"}</Button>
          <SheetClose asChild><Button variant="outline" disabled={pending}>Cancel</Button></SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function ModeOption({ label, desc, on, onClick }: { label: string; desc: string; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "flex flex-col gap-0.5 rounded-lg border px-3 py-2.5 text-left transition-colors",
        on ? "border-primary bg-primary/10" : "border-border hover:border-primary/40",
      )}
    >
      <span className={cn("text-sm font-medium", on ? "text-primary" : "text-heading")}>{label}</span>
      <span className="text-[11px] leading-tight text-muted-foreground">{desc}</span>
    </button>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="flex items-center gap-1 text-xs text-muted-foreground">
        {label}
        {hint ? <FieldHint text={hint} /> : null}
      </Label>
      {children}
    </div>
  );
}

/** Small "?" affordance: shows a short explanation on hover, focus, or tap. */
function FieldHint({ text }: { text: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label="What's this?"
          className="inline-flex text-muted-foreground/60 transition-colors hover:text-primary focus-visible:text-primary focus-visible:outline-none"
        >
          <HelpCircle className="size-3.5" aria-hidden="true" />
        </button>
      </TooltipTrigger>
      <TooltipContent
        side="top"
        className="max-w-[16rem] text-pretty leading-relaxed bg-primary text-primary-foreground [&>svg]:bg-primary [&>svg]:fill-primary"
      >
        {text}
      </TooltipContent>
    </Tooltip>
  );
}
