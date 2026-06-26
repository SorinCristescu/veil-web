"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Sheet, SheetTrigger, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter, SheetClose,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { createGameFromBrief } from "@/app/(studio)/studio/games/actions";

type Audience = "family" | "adults" | "tourists" | "locals";

export function NewGameSheet({ cities }: { cities: Array<{ id: string; name: string }> }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // form state
  const [mode, setMode] = useState<"game" | "guide">("game");
  const [title, setTitle] = useState("");
  const [cityId, setCityId] = useState("");
  const [neighbourhood, setNeighbourhood] = useState("");
  const [radiusM, setRadiusM] = useState("");
  const [theme, setTheme] = useState("");
  const [audience, setAudience] = useState<Audience>("tourists");
  const [difficulty, setDifficulty] = useState(3);
  const [targetSteps, setTargetSteps] = useState(6);
  const [targetDurationMin, setTargetDurationMin] = useState(90);
  const [ro, setRo] = useState(true);
  const [en, setEn] = useState(true);
  const [tone, setTone] = useState("");
  const [brandVoice, setBrandVoice] = useState("");
  const [mustInclude, setMustInclude] = useState("");
  const [avoid, setAvoid] = useState("");
  const [seedNotes, setSeedNotes] = useState("");

  const cityName = cities.find((c) => c.id === cityId)?.name ?? "";
  const languages = [...(ro ? ["ro"] : []), ...(en ? ["en"] : [])] as ("ro" | "en")[];

  function submit() {
    setError(null);
    if (!cityId) return setError("Pick a city");
    if (!theme.trim()) return setError("Theme is required");
    if (languages.length === 0) return setError("Pick at least one language");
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
        difficulty,
        targetSteps,
        targetDurationMin,
        languages,
        tone,
        brandVoice,
        mustInclude: mustInclude ? mustInclude.split(",").map((s) => s.trim()).filter(Boolean) : undefined,
        avoid: avoid ? avoid.split(",").map((s) => s.trim()).filter(Boolean) : undefined,
        seedNotes,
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
            The crew uses this to find real places and draft your game. You stay the author — approve every step.
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-col gap-4 px-4 pb-4">
          <Field label="What are you building?">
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

          <Field label="Working title">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Optional" />
          </Field>

          <Field label="City *">
            <Select value={cityId} onValueChange={setCityId}>
              <SelectTrigger><SelectValue placeholder="Select a city" /></SelectTrigger>
              <SelectContent>
                {cities.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>

          <div className="grid grid-cols-[1fr_120px] gap-3">
            <Field label="Neighbourhood / area">
              <Input value={neighbourhood} onChange={(e) => setNeighbourhood(e.target.value)} placeholder="e.g. Lipscani" />
            </Field>
            <Field label="Radius (m)">
              <Input type="number" value={radiusM} onChange={(e) => setRadiusM(e.target.value)} placeholder="800" />
            </Field>
          </div>

          <Field label="Theme *">
            <Input value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="Cold-War espionage" />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Audience">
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
            <Field label={`Difficulty · ${difficulty}`}>
              <Slider min={1} max={5} step={1} value={[difficulty]} onValueChange={([v]) => setDifficulty(v)} className="py-2.5" />
            </Field>
          </div>

          {mode === "game" ? (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Target steps">
                <Input type="number" value={targetSteps} onChange={(e) => setTargetSteps(Number(e.target.value) || 6)} />
              </Field>
              <Field label="Duration (min)">
                <Input type="number" value={targetDurationMin} onChange={(e) => setTargetDurationMin(Number(e.target.value) || 90)} />
              </Field>
            </div>
          ) : (
            <p className="rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              A guide is an unordered collection — no steps, route, or time limit. Scout places, research them, and keep
              adding more whenever you like.
            </p>
          )}

          <Field label="Languages">
            <div className="flex gap-2">
              <LangToggle code="RO" on={ro} onClick={() => setRo((v) => !v)} />
              <LangToggle code="EN" on={en} onClick={() => setEn((v) => !v)} />
            </div>
          </Field>

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="text-left text-sm font-medium text-primary"
          >
            {showAdvanced ? "− Hide advanced" : "+ Advanced (tone, must-include, avoid)"}
          </button>

          {showAdvanced ? (
            <div className="flex flex-col gap-4 border-l-2 border-border pl-4">
              <Field label="Tone"><Input value={tone} onChange={(e) => setTone(e.target.value)} placeholder="playful, eerie…" /></Field>
              <Field label="Brand voice"><Input value={brandVoice} onChange={(e) => setBrandVoice(e.target.value)} placeholder="keeps narration on-brand" /></Field>
              <Field label="Must-include (comma-separated)"><Input value={mustInclude} onChange={(e) => setMustInclude(e.target.value)} placeholder="Stavropoleos, CEC Palace" /></Field>
              <Field label="Avoid (comma-separated)"><Input value={avoid} onChange={(e) => setAvoid(e.target.value)} placeholder="stairs, bars" /></Field>
              <Field label="Notes for the crew"><Textarea value={seedNotes} onChange={(e) => setSeedNotes(e.target.value)} placeholder="Anything else to steer the build…" rows={3} /></Field>
            </div>
          ) : null}

          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>

        <SheetFooter>
          <Button onClick={submit} disabled={pending}>{pending ? "Creating…" : "Draft with AI"}</Button>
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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function LangToggle({ code, on, onClick }: { code: string; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        on ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground",
      )}
    >
      {code}
    </button>
  );
}
