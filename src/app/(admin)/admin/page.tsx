import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CountUp } from "@/components/marketing/effects";
import { DashCard, KpiCard, KpiGrid, PageHead, StatusPill, type PillVariant } from "@/components/dashboard/widgets";
import { hoursWaiting } from "@/components/dashboard/status";
import { listReviewQueue } from "@/server/authoring/read";

type QueueRow = { id: string; title: string; city: string; creator: string; steps: number; waiting: string; variant: PillVariant; action: string };

const MOCK_QUEUE: QueueRow[] = [
  { id: "q1", title: "Whispers of 1724", city: "Stavropoleos", creator: "@dragos", steps: 4, waiting: "9h", variant: "rev", action: "Review" },
  { id: "q2", title: "The Glass Arcade", city: "Pasajul Macca", creator: "@ioana.v", steps: 3, waiting: "22h", variant: "rev", action: "Review" },
  { id: "q3", title: "Manuc's Bargain", city: "Hanul lui Manuc", creator: "@radu_t", steps: 5, waiting: "41h", variant: "err", action: "Flagged" },
];

const num = "font-[family-name:var(--font-grotesk)] tabular-nums";

async function getQueue(): Promise<QueueRow[]> {
  try {
    const rows = await listReviewQueue();
    if (!rows.length) return MOCK_QUEUE;
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      city: r.cityName ?? "—",
      creator: r.creatorClerkId.slice(0, 8),
      steps: r.stepCount,
      waiting: hoursWaiting(r.createdAt),
      variant: "rev" as PillVariant,
      action: "Review",
    }));
  } catch {
    return MOCK_QUEUE;
  }
}

export default async function AdminPage() {
  const queue = await getQueue();

  return (
    <>
      <PageHead
        eyebrow="Admin Console"
        title="Review queue"
        subtitle="7 games awaiting review · 2 disputes open · București"
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/admin/payouts">Payouts</Link>
            </Button>
            <Button asChild>
              <Link href="/admin/review">Open queue</Link>
            </Button>
          </>
        }
      />

      <KpiGrid>
        <KpiCard label="In queue" value={<CountUp end={7} />} delta="avg 41h" trend="down" />
        <KpiCard label="Approved · 30d" value={<CountUp end={52} />} delta="9" />
        <KpiCard label="Disputes" value={<CountUp end={2} />} delta="needs action" trend="down" />
        <KpiCard label="Payouts due" value={<CountUp end={38400} suffix=" lei" />} delta="this Fri" />
      </KpiGrid>

      <DashCard title="Awaiting review" sub="Oldest first" padded={false}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Game</TableHead>
              <TableHead>Creator</TableHead>
              <TableHead>Steps</TableHead>
              <TableHead>Waiting</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {queue.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <div className="font-serif text-heading">{r.title}</div>
                  <div className="font-[family-name:var(--font-grotesk)] text-xs text-muted-foreground">{r.city}</div>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">{r.creator}</TableCell>
                <TableCell className={num}>{r.steps}</TableCell>
                <TableCell className={num}>{r.waiting}</TableCell>
                <TableCell className="text-right">
                  <Link href={`/admin/review/${r.id}`}>
                    <StatusPill variant={r.variant}>{r.action}</StatusPill>
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </DashCard>
    </>
  );
}
