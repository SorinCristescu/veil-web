import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CountUp } from "@/components/marketing/effects";
import { DashCard, Grid2, KpiCard, KpiGrid, PageHead } from "@/components/dashboard/widgets";

const LEADERBOARD = [
  { rank: 1, player: "@andra.r", games: 19, best: "9:48", you: false },
  { rank: 2, player: "@vladp", games: 17, best: "10:21", you: false },
  { rank: 3, player: "@you", games: 23, best: "11:02", you: true },
  { rank: 4, player: "@maria_b", games: 14, best: "11:40", you: false },
];

const num = "font-[family-name:var(--font-grotesk)] tabular-nums";

export default function PlayerPage() {
  return (
    <>
      <PageHead
        eyebrow="Player"
        title="Tonight in București"
        subtitle="14 live games near you · #1 streak: 6 nights"
        actions={<Button>Browse games</Button>}
      />

      <KpiGrid>
        <KpiCard label="Games played" value={<CountUp end={23} />} delta="4" />
        <KpiCard label="City rank" value={<>#<CountUp end={3} /></>} delta="2" />
        <KpiCard label="Best time" value="11:02" delta="Lion's Gate" />
        <KpiCard label="Crew" value={<CountUp end={5} />} delta="active" />
      </KpiGrid>

      <Grid2>
        <DashCard title="București leaderboard" sub="This week" padded={false}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>Player</TableHead>
                <TableHead>Games</TableHead>
                <TableHead className="text-right">Best</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {LEADERBOARD.map((r) => (
                <TableRow key={r.rank}>
                  <TableCell className={num} style={r.you ? { color: "var(--primary)", fontWeight: 700 } : undefined}>
                    {r.rank}
                  </TableCell>
                  <TableCell className="font-serif text-heading">{r.player}</TableCell>
                  <TableCell className={num}>{r.games}</TableCell>
                  <TableCell className={`${num} text-right`}>{r.best}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DashCard>

        <DashCard title="Continue">
          <div className="text-xl font-serif text-heading">Whispers of 1724</div>
          <div className="mb-3.5 mt-1 text-xs text-muted-foreground">Stavropoleos · step 2 of 4 · paused</div>
          <div className="mb-3.5 h-2 overflow-hidden rounded-full bg-border">
            <div className="h-full w-1/2 bg-primary" />
          </div>
          <Button>Resume on phone</Button>
        </DashCard>
      </Grid2>
    </>
  );
}
