"use client";
import type { WizardVenue } from "./wizard-types";
export function VenuesStep(_props: {
  venues: WizardVenue[];
  onVenuesChange: (v: WizardVenue[]) => void;
  onBack: () => void;
  onContinue: () => void;
}) {
  return <div className="p-4 text-sm text-muted-foreground">Venues step — built in Task 7.</div>;
}
