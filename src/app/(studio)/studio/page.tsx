import Link from "next/link";
import { currentUser } from "@clerk/nextjs/server";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { CountUp } from "@/components/marketing/effects";
import { DashCard, Grid2, KpiCard, KpiGrid, PageHead, PayoutBanner, StatusPill } from "@/components/dashboard/widgets";
import { EarningsChart } from "@/components/dashboard/earnings-chart";
import { gameStatusPill } from "@/components/dashboard/status";
import { getCurrentUser } from "@/server/auth/roles";
import { listCreatorGamesWithCity, listCities } from "@/server/authoring/read";
import { NewGameSheet } from "@/components/dashboard/new-game-sheet";
import { DeleteGameButton } from "@/components/dashboard/delete-game-button";

type ReviewRow = { id: string; title: string; city: string; status: string };

const MOCK_REVIEW: ReviewRow[] = [
  { id: "m1", title: "The Lion's Gate", city: "Curtea Veche", status: "published" },
  { id: "m2", title: "Whispers of 1724", city: "Stavropoleos", status: "in_review" },
  { id: "m3", title: "The Bank That Watched", city: "Palatul CEC", status: "changes_requested" },
  { id: "m4", title: "North of the Arch", city: "Arcul de Triumf", status: "published" },
];

/** Statuses that mean the game is still being created (not yet published/finished). */
const ACTIVE_STATUSES = new Set([
  "draft", "scouting", "places_review", "researching", "routing", "route_review",
  "story", "story_review", "steps", "steps_review", "media", "merchants", "localizing",
  "qa", "ready", "changes_requested",
]);

export default async function StudioPage() {
  const [clerk, cities, user] = await Promise.all([
    currentUser(),
    listCities(),
    getCurrentUser(),
  ]);
  const firstName = clerk?.firstName ?? clerk?.username ?? clerk?.fullName?.split(" ")[0] ?? "there";
  const games = user ? await listCreatorGamesWithCity(user.clerkId) : [];
  // Real creator games when present, otherwise the design's sample rows.
  const hasRealGames = games.length > 0;
  const rows: ReviewRow[] = hasRealGames
    ? games.map((g) => ({ id: g.id, title: g.title, city: g.cityName ?? "—", status: g.status }))
    : MOCK_REVIEW;

  return (
    <>
      <PageHead
        eyebrow="Creator Studio"
        title={`Welcome back, ${firstName}.`}
        subtitle="3 published games · 2 in review · București"
        actions={
          <>
            <Button variant="outline">Preview</Button>
            <NewGameSheet cities={cities} />
          </>
        }
      />

      <PayoutBanner
        title="Finish payout setup"
        description="connect Stripe and verify your identity to release 4.820 lei in held earnings."
        cta="Connect Stripe"
      />

      <KpiGrid>
        <KpiCard label="Earnings · 30d" value={<CountUp end={4820} suffix=" lei" />} delta={<>18% vs 30d</>} />
        <KpiCard label="Tickets sold" value={<CountUp end={214} />} delta="32" />
        <KpiCard label="Avg. rating" value={<CountUp end={4.7} decimals={1} />} delta="0.2" />
        <KpiCard label="Completion rate" value={<CountUp end={81} suffix="%" />} delta="3%" trend="down" />
      </KpiGrid>

      <Grid2>
        <DashCard title="Earnings">
          <EarningsChart />
        </DashCard>
        <DashCard title="Games status" padded={false}>
          <Table>
            <TableBody>
              {rows.map((r) => {
                const pill = gameStatusPill(r.status);
                const inProgress = hasRealGames && ACTIVE_STATUSES.has(r.status);
                return (
                  <TableRow key={r.id}>
                    <TableCell>
                      <Link href={`/studio/games/${r.id}`} className="block transition-colors hover:text-primary">
                        <div className="font-serif text-heading">{r.title}</div>
                        <div className="font-[family-name:var(--font-grotesk)] text-xs text-muted-foreground">{r.city}</div>
                      </Link>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <StatusPill variant={pill.variant}>{pill.label}</StatusPill>
                        {inProgress ? (
                          <>
                            <Button asChild size="sm">
                              <Link href={`/studio/games/${r.id}`}>Continue</Link>
                            </Button>
                            <DeleteGameButton gameId={r.id} title={r.title} compact variant="ghost" />
                          </>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </DashCard>
      </Grid2>
    </>
  );
}
