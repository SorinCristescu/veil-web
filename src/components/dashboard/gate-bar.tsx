"use client";

import { Check, RefreshCw, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * GateBar — the reusable HITL checkpoint actions (Approve / Request changes /
 * Regenerate) shown under a stage artifact. Wired per-stage to a server action
 * that records the checkpoint and advances the pipeline.
 */
export function GateBar({
  approveLabel = "Approve",
  onApprove,
  onRequestChanges,
  onRegenerate,
  busy = false,
  disabled = false,
  className,
}: {
  approveLabel?: string;
  onApprove: () => void;
  onRequestChanges?: () => void;
  onRegenerate?: () => void;
  busy?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <Button onClick={onApprove} disabled={busy || disabled}>
        <Check className="size-4" />
        {busy ? "Working…" : approveLabel}
      </Button>
      {onRequestChanges ? (
        <Button variant="outline" onClick={onRequestChanges} disabled={busy || disabled}>
          <MessageSquare className="size-4" />
          Request changes
        </Button>
      ) : null}
      {onRegenerate ? (
        <Button variant="ghost" onClick={onRegenerate} disabled={busy || disabled}>
          <RefreshCw className="size-4" />
          Regenerate
        </Button>
      ) : null}
    </div>
  );
}
