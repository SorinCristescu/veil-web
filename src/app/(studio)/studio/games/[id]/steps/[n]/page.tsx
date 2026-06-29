import Link from "next/link";
import { Button } from "@/components/ui/button";
import { DashCard, PageHead } from "@/components/dashboard/widgets";
import { StepEditorCanvas, type CompletionRule, type StepEditorInitial } from "@/components/dashboard/step-editor-canvas";
import { getCurrentUser } from "@/server/auth/roles";
import { getGameForCreator } from "@/server/authoring/read";

const SAMPLE_PINS = [
  { n: 1, x: 20, y: 40 },
  { n: 2, x: 30, y: 62 },
  { n: 3, x: 38, y: 46 },
  { n: 4, x: 58, y: 58 },
  { n: 5, x: 70, y: 34 },
];

function sampleInitial(n: number): StepEditorInitial {
  const idx = Math.min(Math.max(n - 1, 0), SAMPLE_PINS.length - 1);
  return {
    stepNumber: n,
    riddle: "Where the merchant once weighed silver, find the year carved above the arch.",
    rule: "location_only",
    radius: 28,
    merchantOffer: true,
    arCharacter: true,
    pins: SAMPLE_PINS,
    activeIndex: idx,
  };
}

function ruleFromSpec(spec: unknown): CompletionRule {
  const type = (spec as { type?: string } | null)?.type;
  if (type === "qr") return "qr";
  if (type === "photo") return "photo";
  return "location_only";
}

async function loadInitial(gameId: string, n: number): Promise<{ initial: StepEditorInitial; canSave: boolean; title: string; total: number }> {
  try {
    const user = await getCurrentUser();
    if (!user) return { initial: sampleInitial(n), canSave: false, title: "The Lion's Gate", total: 5 };
    const game = await getGameForCreator(gameId, user.clerkId);
    const step = game.steps[n - 1];
    if (!step) return { initial: sampleInitial(n), canSave: false, title: game.title, total: game.steps.length };
    const pins = game.steps.map((s, i) => ({
      n: i + 1,
      x: SAMPLE_PINS[i % SAMPLE_PINS.length].x,
      y: SAMPLE_PINS[i % SAMPLE_PINS.length].y,
    }));
    return {
      initial: {
        stepId: step.id,
        stepNumber: n,
        riddle: step.narrative ?? "",
        rule: ruleFromSpec(step.answerSpec),
        radius: step.geofence?.radiusM ?? 28,
        merchantOffer: false,
        arCharacter: false,
        geo: step.geofence ? { lat: step.geofence.lat, lng: step.geofence.lng } : undefined,
        pins,
        activeIndex: n - 1,
      },
      canSave: true,
      title: game.title,
      total: game.steps.length,
    };
  } catch {
    return { initial: sampleInitial(n), canSave: false, title: "The Lion's Gate", total: 5 };
  }
}

export default async function StepEditorPage({ params }: { params: Promise<{ id: string; n: string }> }) {
  const { id, n } = await params;
  const stepNumber = Math.max(1, Number(n) || 1);
  const { initial, canSave, title, total } = await loadInitial(id, stepNumber);

  return (
    <>
      <PageHead
        eyebrow="Creator Studio"
        title={`Step editor — “${title}”`}
        subtitle={`Drag a pin to move a step. Step ${stepNumber} of ${total}.`}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href={`/studio/games/${id}/edit`}>Back to builder</Link>
            </Button>
            <Button>Submit for review</Button>
          </>
        }
      />
      <DashCard padded={false}>
        <StepEditorCanvas initial={initial} canSave={canSave} />
      </DashCard>
    </>
  );
}
