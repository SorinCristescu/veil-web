import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CountUp } from "@/components/marketing/effects";
import { DashCard, KpiCard, KpiGrid, PageHead, StatusPill } from "@/components/dashboard/widgets";

const OFFERS = [
  { title: "☕ Free espresso + bonus hint", attached: "The Lion's Gate", redemptions: 128 },
  { title: "📖 10% off + time bonus", attached: "2 games", redemptions: 58 },
];

const num = "font-[family-name:var(--font-grotesk)] tabular-nums";

export default function MerchantPage() {
  return (
    <>
      <PageHead
        eyebrow="Merchant Portal"
        title="Cărturești Carusel"
        subtitle="2 active offers · attached to 3 games"
        actions={<Button>New offer</Button>}
      />

      <KpiGrid>
        <KpiCard label="Redemptions · 30d" value={<CountUp end={186} />} delta="41" />
        <KpiCard label="Foot traffic" value={<CountUp end={640} suffix="+" />} delta="12%" />
        <KpiCard label="Offers live" value={<CountUp end={2} />} delta="ok" />
        <KpiCard label="Avg. basket" value={<CountUp end={34} suffix=" lei" />} delta="6%" />
      </KpiGrid>

      <DashCard title="Active offers" padded={false}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Offer</TableHead>
              <TableHead>Attached to</TableHead>
              <TableHead>Redemptions</TableHead>
              <TableHead className="text-right">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {OFFERS.map((o) => (
              <TableRow key={o.title}>
                <TableCell className="font-serif text-heading">{o.title}</TableCell>
                <TableCell className="text-xs text-muted-foreground">{o.attached}</TableCell>
                <TableCell className={num}>{o.redemptions}</TableCell>
                <TableCell className="text-right">
                  <StatusPill variant="ok">Live</StatusPill>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </DashCard>
    </>
  );
}
