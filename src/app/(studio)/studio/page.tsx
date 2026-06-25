import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { CountUp } from "@/components/marketing/effects";
import { DashCard, Grid2, KpiCard, KpiGrid, PageHead, PayoutBanner, StatusPill } from "@/components/dashboard/widgets";
import { EarningsChart } from "@/components/dashboard/earnings-chart";
import { gameStatusPill } from "@/components/dashboard/status";
import { getCurrentUser } from "@/server/auth/roles";
import { listCreatorGamesWithCity } from "@/server/authoring/read";

type ReviewRow = { id: string; title: string; city: string; status: string };

const MOCK_REVIEW: ReviewRow[] = [
  { id: "m1", title: "The Lion's Gate", city: "Curtea Veche", status: "published" },
  { id: "m2", title: "Whispers of 1724", city: "Stavropoleos", status: "in_review" },
  { id: "m3", title: "The Bank That Watched", city: "Palatul CEC", status: "changes_requested" },
  { id: "m4", title: "North of the Arch", city: "Arcul de Triumf", status: "published" },
];

/** Real creator games when present, otherwise the design's sample rows. */
async function getReviewRows(): Promise<ReviewRow[]> {
  try {
    const user = await getCurrentUser();
    if (!user) return MOCK_REVIEW;
    const games = await listCreatorGamesWithCity(user.clerkId);
    if (!games.length) return MOCK_REVIEW;
    return games.map((g) => ({ id: g.id, title: g.title, city: g.cityName ?? "—", status: g.status }));
  } catch {
    return MOCK_REVIEW;
  }
}

export default async function StudioPage() {
  const rows = await getReviewRows();

  return (
    <>
      <PageHead
        eyebrow="Creator Studio"
        title="Welcome back, Dragoș."
        subtitle="3 published games · 2 in review · București"
        actions={
          <>
            <Button variant="outline">Preview</Button>
            <Button asChild>
              <Link href="/studio/games/new">
                <Plus /> New game
              </Link>
            </Button>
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
        <DashCard title="Review status" padded={false}>
          <Table>
            <TableBody>
              {rows.map((r) => {
                const pill = gameStatusPill(r.status);
                return (
                  <TableRow key={r.id}>
                    <TableCell>
                      <div className="font-serif text-heading">{r.title}</div>
                      <div className="font-[family-name:var(--font-grotesk)] text-xs text-muted-foreground">{r.city}</div>
                    </TableCell>
                    <TableCell className="text-right">
                      <StatusPill variant={pill.variant}>{pill.label}</StatusPill>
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
