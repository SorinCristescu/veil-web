"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Store, MapPin, ClipboardCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { PageHead } from "@/components/dashboard/widgets";
import { saveIdentityAction, submitMerchantAction } from "@/app/(merchant)/merchant/actions";
import { VenuesStep } from "./venues-step";
import type { WizardIdentity, WizardVenue } from "./wizard-types";

const STEPS = [
  { id: "identity", title: "Business", icon: Store },
  { id: "venues", title: "Venues", icon: MapPin },
  { id: "review", title: "Review", icon: ClipboardCheck },
] as const;

export function OnboardingWizard({
  identity: initialIdentity,
  venues: initialVenues,
  rejectionReason,
}: {
  identity: WizardIdentity;
  venues: WizardVenue[];
  rejectionReason: string | null;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [identity, setIdentity] = useState(initialIdentity);
  const [venues, setVenues] = useState(initialVenues);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [persisted, setPersisted] = useState(
    Boolean(initialIdentity.legalName.trim() && initialIdentity.contactEmail.trim()),
  );

  const setIdentityField = (patch: Partial<WizardIdentity>) => {
    setIdentity((cur) => ({ ...cur, ...patch }));
    setPersisted(false);
  };

  const saveIdentity = (next: () => void) =>
    start(async () => {
      setError(null);
      const res = await saveIdentityAction(identity);
      if (res.ok) { setPersisted(true); next(); }
      else setError(res.error);
    });

  const submit = () =>
    start(async () => {
      setError(null);
      const res = await submitMerchantAction();
      if (res.ok) router.refresh();
      else setError(res.error);
    });

  return (
    <>
      <PageHead eyebrow="Merchant Portal" title="Set up your business" subtitle="Identity → venues → submit for review." />

      {rejectionReason ? (
        <p className="mb-4 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-warning">
          Changes requested: {rejectionReason}
        </p>
      ) : null}

      {/* Stepper */}
      <div className="mb-5 flex items-center gap-2">
        {STEPS.map((s, i) => {
          const canGoTo = i <= step || persisted;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => { if (canGoTo) setStep(i); }}
              disabled={!canGoTo}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
                i === step ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground",
                !canGoTo && "cursor-not-allowed opacity-50",
              )}
            >
              <s.icon className="size-3.5" /> {s.title}
            </button>
          );
        })}
      </div>

      {step === 0 ? (
        <div className="flex max-w-md flex-col gap-4 rounded-lg border border-border bg-card p-5">
          <Field label="Legal business name *">
            <Input value={identity.legalName} onChange={(e) => setIdentityField({ legalName: e.target.value })} placeholder="Cărturești SRL" />
          </Field>
          <Field label="Registration / VAT">
            <Input value={identity.vatId} onChange={(e) => setIdentityField({ vatId: e.target.value })} placeholder="RO12345678" />
          </Field>
          <Field label="Contact email *">
            <Input type="email" value={identity.contactEmail} onChange={(e) => setIdentityField({ contactEmail: e.target.value })} placeholder="hello@business.ro" />
          </Field>
          <Field label="Contact phone">
            <Input value={identity.contactPhone} onChange={(e) => setIdentityField({ contactPhone: e.target.value })} placeholder="+40…" />
          </Field>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <Button
            onClick={() => saveIdentity(() => setStep(1))}
            disabled={pending || !identity.legalName.trim() || !identity.contactEmail.trim()}
          >
            {pending ? "Saving…" : "Continue"}
          </Button>
        </div>
      ) : null}

      {step === 1 ? (
        <VenuesStep
          venues={venues}
          onVenuesChange={setVenues}
          onBack={() => setStep(0)}
          onContinue={() => setStep(2)}
        />
      ) : null}

      {step === 2 ? (
        <div className="flex max-w-md flex-col gap-4 rounded-lg border border-border bg-card p-5">
          <h3 className="text-lg text-heading">Review & submit</h3>
          <p className="text-sm text-muted-foreground">{identity.legalName} · {identity.contactEmail}</p>
          <ul className="space-y-1 text-sm">
            {venues.map((v) => (
              <li key={v.id} className="text-foreground/90">📍 {v.name} — {v.radiusM}m radius</li>
            ))}
          </ul>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setStep(1)} disabled={pending}>Back</Button>
            <Button onClick={submit} disabled={pending || venues.length === 0}>
              {pending ? "Submitting…" : "Submit for review"}
            </Button>
          </div>
        </div>
      ) : null}
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}
