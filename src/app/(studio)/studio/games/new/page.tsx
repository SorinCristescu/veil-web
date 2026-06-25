import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DashCard, PageHead } from "@/components/dashboard/widgets";

const grotesk = "font-[family-name:var(--font-grotesk)]";

// Scaffold for the New Game flow (city/theme/area → AI draft). Wiring to
// createGame + the AI drafting panel lands in a later iteration.
export default function NewGamePage() {
  return (
    <>
      <PageHead eyebrow="Creator Studio" title="New game" subtitle="Pick a city, theme and area — then let the AI draft your story." />
      <DashCard title="Start a draft">
        <div className="grid max-w-xl gap-4">
          <div>
            <Label className={`${grotesk} text-xs uppercase tracking-wide text-muted-foreground`}>Working title</Label>
            <Input placeholder="The Lion's Gate" className="mt-1.5" />
          </div>
          <div>
            <Label className={`${grotesk} text-xs uppercase tracking-wide text-muted-foreground`}>City</Label>
            <Input placeholder="București" className="mt-1.5" />
          </div>
          <div>
            <Label className={`${grotesk} text-xs uppercase tracking-wide text-muted-foreground`}>Theme / area</Label>
            <Input placeholder="Centrul Vechi — merchant history" className="mt-1.5" />
          </div>
          <Button className="justify-self-start">Draft with AI</Button>
        </div>
      </DashCard>
    </>
  );
}
