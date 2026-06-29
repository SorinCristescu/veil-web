"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Hammer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter, SheetClose,
} from "@/components/ui/sheet";
import { updateBrief } from "@/app/(studio)/studio/games/[id]/actions";

export interface BuildSetupValues {
  difficulty: number;
  targetDurationMin: number;
  tone: string;
  brandVoice: string;
}

/**
 * Just-in-time brief, Build edition. Opens on the right as the creator enters the
 * Build phase and gathers the inputs the Build-phase agents need — duration (Route
 * Planner), difficulty (Puzzle Designer + Playtester), tone & brand voice (Narrative
 * Designer) — rather than front-loading them in the New-Game brief. Persisted onto
 * the brief via `updateBrief`; safe to skip (the values keep their defaults).
 */
export function BuildSetupSheet({
  open,
  onOpenChange,
  gameId,
  initial,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  gameId: string;
  initial: BuildSetupValues;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [difficulty, setDifficulty] = useState(initial.difficulty);
  const [targetDurationMin, setTargetDurationMin] = useState(initial.targetDurationMin);
  const [tone, setTone] = useState(initial.tone);
  const [brandVoice, setBrandVoice] = useState(initial.brandVoice);

  // Re-sync when the sheet is (re)opened for a game with different saved values.
  useEffect(() => {
    if (open) {
      setDifficulty(initial.difficulty);
      setTargetDurationMin(initial.targetDurationMin);
      setTone(initial.tone);
      setBrandVoice(initial.brandVoice);
      setError(null);
    }
  }, [open, initial.difficulty, initial.targetDurationMin, initial.tone, initial.brandVoice]);

  function save() {
    setError(null);
    startTransition(async () => {
      const res = await updateBrief(gameId, { difficulty, targetDurationMin, tone, brandVoice });
      if (res.ok) {
        onOpenChange(false);
        router.refresh();
      } else {
        setError(res.error);
      }
    });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="dash-grotesk flex w-full flex-col gap-0 overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Hammer className="size-4 text-primary" /> Shape the build
          </SheetTitle>
          <SheetDescription>
            A few choices for the next stages — the route, the story, and the puzzles. You can change these later;
            each one is read by the agent at its own step.
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-col gap-5 px-4 pb-4">
          <Field label={`Difficulty · ${difficulty}`} help="Targets how hard the puzzles play — the Playtester scores each clue against this.">
            <Slider min={1} max={5} step={1} value={[difficulty]} onValueChange={([v]) => setDifficulty(v)} className="py-2.5" />
          </Field>

          <Field label="Target duration (min)" help="Roughly how long the walk should take. Guides the Route Planner's leg lengths and pacing.">
            <Input
              type="number"
              value={targetDurationMin}
              onChange={(e) => setTargetDurationMin(Number(e.target.value) || 90)}
            />
          </Field>

          <Field label="Tone" help="The narration's mood. Used by the Narrative Designer.">
            <Input value={tone} onChange={(e) => setTone(e.target.value)} placeholder="playful, eerie, noir…" />
          </Field>

          <Field label="Brand voice" help="Keeps narration on-brand if you have a house style.">
            <Input value={brandVoice} onChange={(e) => setBrandVoice(e.target.value)} placeholder="optional" />
          </Field>

          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>

        <SheetFooter>
          <Button onClick={save} disabled={pending}>{pending ? "Saving…" : "Save & continue"}</Button>
          <SheetClose asChild><Button variant="outline" disabled={pending}>Skip for now</Button></SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function Field({ label, help, children }: { label: string; help?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
      {help ? <p className="text-[11px] leading-snug text-muted-foreground/80">{help}</p> : null}
    </div>
  );
}
