import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const grotesk = "font-[family-name:var(--font-grotesk)]";

export function PayoutBanner({
  title,
  description,
  cta,
}: {
  title: string;
  description: string;
  cta: string;
}) {
  return (
    <div className="mb-[22px] flex items-center gap-3.5 rounded-lg border border-warning/40 bg-warning/10 px-[18px] py-3.5 text-sm">
      <AlertTriangle className="size-5 shrink-0 text-warning" />
      <span>
        <b className="text-heading">{title}</b> — {description}
      </span>
      <Button size="sm" className={cn(grotesk, "ml-auto")}>
        {cta}
      </Button>
    </div>
  );
}

export function PageHead({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow: string;
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-5">
      <div>
        <p className={cn(grotesk, "text-xs font-semibold uppercase tracking-[0.16em] text-primary")}>{eyebrow}</p>
        <h1 className="mt-1.5 text-3xl">{title}</h1>
        {subtitle ? <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex gap-2.5">{actions}</div> : null}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  delta,
  trend = "up",
}: {
  label: string;
  value: ReactNode;
  delta?: ReactNode;
  trend?: "up" | "down";
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-[18px] shadow-[0_24px_60px_-30px_rgba(0,0,0,0.8)]">
      <div className={cn(grotesk, "text-xs uppercase tracking-wide text-muted-foreground")}>{label}</div>
      <div className={cn(grotesk, "mt-2 text-3xl font-bold tracking-tight text-heading")}>{value}</div>
      {delta ? (
        <div className={cn(grotesk, "mt-0.5 inline-flex items-center gap-1 text-[0.78rem]", trend === "up" ? "text-success" : "text-error")}>
          {trend === "up" ? "▲" : "▼"} {delta}
        </div>
      ) : null}
    </div>
  );
}

export function KpiGrid({ children }: { children: ReactNode }) {
  return <div className="mb-[22px] grid grid-cols-2 gap-3.5 lg:grid-cols-4">{children}</div>;
}

export type PillVariant = "ok" | "warn" | "err" | "rev";

const PILL_STYLES: Record<PillVariant, string> = {
  ok: "text-success border-success/40 bg-success/10",
  warn: "text-warning border-warning/40 bg-warning/10",
  err: "text-error border-error/40 bg-error/10",
  rev: "text-brand-peach border-brand-peach/40 bg-brand-peach/10",
};

export function StatusPill({ variant, children }: { variant: PillVariant; children: ReactNode }) {
  return (
    <span
      className={cn(
        grotesk,
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.72rem] font-semibold",
        PILL_STYLES[variant],
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {children}
    </span>
  );
}

export function DashCard({
  title,
  sub,
  action,
  padded = true,
  className,
  children,
}: {
  title?: string;
  sub?: ReactNode;
  action?: ReactNode;
  padded?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("overflow-hidden rounded-lg border border-border bg-card shadow-[0_24px_60px_-30px_rgba(0,0,0,0.8)]", className)}>
      {title || action ? (
        <div className="flex items-center justify-between border-b border-border px-[18px] py-4">
          <div>
            {title ? <h3 className="text-lg">{title}</h3> : null}
            {sub ? <div className={cn(grotesk, "text-[0.76rem] text-muted-foreground")}>{sub}</div> : null}
          </div>
          {action}
        </div>
      ) : null}
      <div className={padded ? "p-[18px]" : undefined}>{children}</div>
    </div>
  );
}

export function Grid2({ children }: { children: ReactNode }) {
  return <div className="mb-[18px] grid grid-cols-1 gap-[18px] lg:grid-cols-[1.6fr_1fr]">{children}</div>;
}
