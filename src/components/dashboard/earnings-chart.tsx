"use client";

import * as React from "react";
import { Area, AreaChart, ResponsiveContainer } from "recharts";
import { cn } from "@/lib/utils";

const SERIES = [120, 160, 140, 200, 180, 260, 230, 300, 280, 360, 320, 420, 390, 480].map((v, i) => ({ i, v }));
const TABS = ["30d", "90d", "Year"] as const;
const grotesk = "font-[family-name:var(--font-grotesk)]";

export function EarningsChart() {
  const [tab, setTab] = React.useState<(typeof TABS)[number]>("30d");

  return (
    <div>
      <div className="mb-2 flex items-center justify-end">
        <div className={cn(grotesk, "inline-flex overflow-hidden rounded-lg border border-border text-[0.74rem] font-semibold")}>
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={cn("px-3 py-1.5", tab === t ? "bg-primary text-primary-foreground" : "text-muted-foreground")}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="h-[180px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={SERIES} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
            <defs>
              <linearGradient id="earnFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--brand-relic)" stopOpacity={0.34} />
                <stop offset="100%" stopColor="var(--brand-relic)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <Area
              type="monotone"
              dataKey="v"
              stroke="var(--brand-relic)"
              strokeWidth={2.4}
              fill="url(#earnFill)"
              dot={false}
              isAnimationActive
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className={cn(grotesk, "mt-2 flex justify-between px-0.5 text-[0.68rem] text-muted-foreground")}>
        <span>1 Mai</span>
        <span>8</span>
        <span>15</span>
        <span>22</span>
        <span>29 Mai</span>
      </div>
    </div>
  );
}
