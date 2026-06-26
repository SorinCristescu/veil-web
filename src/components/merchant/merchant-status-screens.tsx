import { Clock, CheckCircle2 } from "lucide-react";
import { PageHead } from "@/components/dashboard/widgets";

export function PendingScreen() {
  return (
    <>
      <PageHead eyebrow="Merchant Portal" title="Submitted for review" subtitle="We'll email you when it's approved." />
      <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-5">
        <Clock className="size-6 text-primary" />
        <p className="text-sm text-muted-foreground">
          Your business is in the admin review queue. Once approved, your venues go live and you can build offers.
        </p>
      </div>
    </>
  );
}

export function ApprovedScreen({ name }: { name: string }) {
  return (
    <>
      <PageHead eyebrow="Merchant Portal" title={name || "Your business"} subtitle="You're live." />
      <div className="flex items-center gap-3 rounded-lg border border-success/40 bg-success/10 p-5">
        <CheckCircle2 className="size-6 text-success" />
        <p className="text-sm text-foreground/90">Approved. Offers and analytics are coming in the next release.</p>
      </div>
    </>
  );
}
