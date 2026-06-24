import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DashCard, Grid2, PageHead, StatusPill } from "@/components/dashboard/widgets";
import { gameStatusPill } from "@/components/dashboard/status";
import { getCurrentUser } from "@/server/auth/roles";
import { getGameForCreator } from "@/server/authoring/read";
import { CoverUploader } from "@/components/studio/cover-uploader";

type StepRow = { order: number; narrative: string };
type Builder = { title: string; city: string; status: string; languages: string[]; steps: StepRow[] };

const SAMPLE: Builder = {
  title: "The Lion's Gate",
  city: "Curtea Veche",
  status: "published",
  languages: ["en", "ro"],
  steps: [
    { order: 1, narrative: "Begin where the old court kept its lions." },
    { order: 2, narrative: "Find the saint above the smallest church." },
    { order: 3, narrative: "Where the merchant once weighed silver, find the year carved above the arch." },
    { order: 4, narrative: "Follow the passage of glass to the watching bank." },
    { order: 5, narrative: "End beneath the gate that gave the game its name." },
  ],
};

async function loadBuilder(gameId: string): Promise<Builder> {
  try {
    const user = await getCurrentUser();
    if (!user) return SAMPLE;
    const game = await getGameForCreator(gameId, user.clerkId);
    return {
      title: game.title,
      city: game.cityId,
      status: game.status,
      languages: game.languageTags,
      steps: game.steps.map((s) => ({ order: s.orderIndex + 1, narrative: s.narrative ?? "Untitled step" })),
    };
  } catch {
    return SAMPLE;
  }
}

const grotesk = "font-[family-name:var(--font-grotesk)]";

export default async function GameBuilderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const game = await loadBuilder(id);
  const pill = gameStatusPill(game.status);

  return (
    <>
      <PageHead
        eyebrow="Game builder"
        title={game.title}
        subtitle={`${game.city} · ${game.steps.length} steps`}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href={`/studio/games/${id}/pricing`}>Pricing</Link>
            </Button>
            <Button asChild>
              <Link href={`/studio/games/${id}/submit`}>Submit for review</Link>
            </Button>
          </>
        }
      />

      <Grid2>
        <DashCard title="Steps" sub="Step 1 is the starting point" padded={false}>
          <ul>
            {game.steps.map((s) => (
              <li key={s.order} className="border-b border-border last:border-0">
                <Link
                  href={`/studio/games/${id}/steps/${s.order}`}
                  className="flex items-center gap-3 px-[18px] py-3 hover:bg-foreground/[0.04]"
                >
                  <span className={`${grotesk} grid size-7 shrink-0 place-items-center rounded-md bg-accent text-xs font-bold text-primary`}>
                    {s.order}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm">{s.narrative}</span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
          <div className="p-[18px]">
            <Button variant="outline" className="w-full">
              <Plus /> Add step
            </Button>
          </div>
        </DashCard>

        <DashCard title="Game settings">
          <dl className={`${grotesk} text-sm`}>
            <Row k="Status">
              <StatusPill variant={pill.variant}>{pill.label}</StatusPill>
            </Row>
            <Row k="City">{game.city}</Row>
            <Row k="Languages">{game.languages.join(" · ").toUpperCase()}</Row>
            <Row k="Steps">{game.steps.length}</Row>
          </dl>
        </DashCard>

        <DashCard title="Cover image">
          <CoverUploader gameId={id} initialUrl={null} />
        </DashCard>
      </Grid2>
    </>
  );
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-border py-3 last:border-0">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="font-semibold text-heading">{children}</dd>
    </div>
  );
}
