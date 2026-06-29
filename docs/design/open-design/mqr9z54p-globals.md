/_ =====================================================================
Veil — shadcn/ui theme
Tailwind v4 + shadcn (CSS-first). Drop into app/globals.css.
Palette: Relic (primary), Ink/Onyx (dark), Dorian (light),
Slate/Light Slate (text), Peach (illustration), status colors.
For Tailwind v3 / classic shadcn, use the HSL block in
Veil_Color_System.md instead.
===================================================================== _/

@import "tailwindcss";
@custom-variant dark (&:is(.dark \*));

:root {
--radius: 0.625rem;

/_ surfaces & text _/
--background: #D9AC55; /_ Relic — light background _/
--foreground: #4A4A68; /_ Slate — body text _/
--heading: #0E0E2C; /_ Onyx — headings _/
--card: #D9AC55; /_ Relic — raised surface (light) _/
--card-foreground: #4A4A68;
--popover: #D9AC55; /_ Relic _/
--popover-foreground: #4A4A68;

/_ brand / interactive _/
--primary: #0E0E2C; /_ Onyx — CTAs, focus/active (light) _/
--primary-foreground: #ECF1F4; /_ Dorian text on Onyx _/
--secondary: #E1E7EB;
--secondary-foreground: #0E0E2C;
--muted: #E4E9ED;
--muted-foreground: #8C8CA1; /_ Light Slate — helper/de-emphasized _/
--accent: color-mix(in srgb, #D9AC55 12%, transparent); /_ Relic @ 12% — subtle bg _/
--accent-foreground: #0E0E2C;

/_ feedback _/
--destructive: #FD5B82; /_ error _/
--destructive-foreground: #2B0B14;

/_ lines & focus _/
--border: color-mix(in srgb, #D9AC55 12%, transparent); /_ Relic @ 12% _/
--input: color-mix(in srgb, #D9AC55 12%, transparent);
--ring: #0E0E2C; /_ Onyx — focus ring (light) _/

/_ status (toasts / notification cards) _/
--success: #06CF9F; --success-foreground: #06231A; /_ confirmed _/
--warning: #E8973A; --warning-foreground: #2A1605; /\* _ proposed (spec was pink) _/
--error: #FD5B82; --error-foreground: #2B0B14;

/_ brand extras _/
--brand-relic: #D9AC55;
--brand-peach: #F3D9DA; /_ accenting & illustration _/
--brand-onyx: #0E0E2C;
--brand-ink: #0A0B14;
--overlay: color-mix(in srgb, #0E0E2C 55%, transparent); /_ Onyx overlay _/

/_ charts _/
--chart-1: #D9AC55; --chart-2: #06CF9F; --chart-3: #4A4A68;
--chart-4: #F3D9DA; --chart-5: #8C8CA1;

/_ sidebar _/
--sidebar: #FFFFFF; --sidebar-foreground: #4A4A68;
--sidebar-primary: #0E0E2C; --sidebar-primary-foreground: #ECF1F4;
--sidebar-accent: color-mix(in srgb, #D9AC55 12%, transparent); --sidebar-accent-foreground: #0E0E2C;
--sidebar-border: color-mix(in srgb, #D9AC55 12%, transparent); --sidebar-ring: #0E0E2C;
}

.dark {
--background: #0A0B14; /_ Ink _/
--foreground: #ECF1F4; /_ Dorian _/
--heading: #ECF1F4;
--card: #0E0E2C; /_ Onyx — raised surface _/
--card-foreground: #ECF1F4;
--popover: #0E0E2C;
--popover-foreground: #ECF1F4;

--primary: #D9AC55;
--primary-foreground: #0A0B14;
--secondary: #1B1B33;
--secondary-foreground: #ECF1F4;
--muted: #17172B;
--muted-foreground: #8C8CA1;
--accent: color-mix(in srgb, #ECF1F4 10%, transparent);
--accent-foreground: #ECF1F4;

--destructive: #FD5B82;
--destructive-foreground: #2B0B14;

--border: color-mix(in srgb, #ECF1F4 12%, transparent); /_ faint Dorian hairline _/
--input: color-mix(in srgb, #ECF1F4 14%, transparent);
--ring: #D9AC55;

--success: #06CF9F; --success-foreground: #06231A;
--warning: #E8973A; --warning-foreground: #2A1605;
--error: #FD5B82; --error-foreground: #2B0B14;

--brand-relic: #D9AC55;
--brand-peach: #F3D9DA;
--brand-onyx: #0E0E2C;
--brand-ink: #0A0B14;
--overlay: color-mix(in srgb, #0A0B14 70%, transparent);

--chart-1: #D9AC55; --chart-2: #06CF9F; --chart-3: #8C8CA1;
--chart-4: #F3D9DA; --chart-5: #ECF1F4;

--sidebar: #0E0E2C; --sidebar-foreground: #ECF1F4;
--sidebar-primary: #D9AC55; --sidebar-primary-foreground: #0A0B14;
--sidebar-accent: color-mix(in srgb, #ECF1F4 10%, transparent);
--sidebar-accent-foreground: #ECF1F4;
--sidebar-border: color-mix(in srgb, #ECF1F4 12%, transparent);
--sidebar-ring: #D9AC55;
}

/_ Map tokens into Tailwind's theme so utilities like bg-primary,
text-muted-foreground, border-border, bg-success, etc. work. _/
@theme inline {
--color-background: var(--background);
--color-foreground: var(--foreground);
--color-heading: var(--heading);
--color-card: var(--card);
--color-card-foreground: var(--card-foreground);
--color-popover: var(--popover);
--color-popover-foreground: var(--popover-foreground);
--color-primary: var(--primary);
--color-primary-foreground: var(--primary-foreground);
--color-secondary: var(--secondary);
--color-secondary-foreground: var(--secondary-foreground);
--color-muted: var(--muted);
--color-muted-foreground: var(--muted-foreground);
--color-accent: var(--accent);
--color-accent-foreground: var(--accent-foreground);
--color-destructive: var(--destructive);
--color-destructive-foreground: var(--destructive-foreground);
--color-border: var(--border);
--color-input: var(--input);
--color-ring: var(--ring);

--color-success: var(--success);
--color-success-foreground: var(--success-foreground);
--color-warning: var(--warning);
--color-warning-foreground: var(--warning-foreground);
--color-error: var(--error);
--color-error-foreground: var(--error-foreground);

--color-brand-relic: var(--brand-relic);
--color-brand-peach: var(--brand-peach);
--color-brand-onyx: var(--brand-onyx);
--color-brand-ink: var(--brand-ink);
--color-overlay: var(--overlay);

--color-chart-1: var(--chart-1);
--color-chart-2: var(--chart-2);
--color-chart-3: var(--chart-3);
--color-chart-4: var(--chart-4);
--color-chart-5: var(--chart-5);

--color-sidebar: var(--sidebar);
--color-sidebar-foreground: var(--sidebar-foreground);
--color-sidebar-primary: var(--sidebar-primary);
--color-sidebar-primary-foreground: var(--sidebar-primary-foreground);
--color-sidebar-accent: var(--sidebar-accent);
--color-sidebar-accent-foreground: var(--sidebar-accent-foreground);
--color-sidebar-border: var(--sidebar-border);
--color-sidebar-ring: var(--sidebar-ring);

--radius-sm: calc(var(--radius) - 4px);
--radius-md: calc(var(--radius) - 2px);
--radius-lg: var(--radius);
--radius-xl: calc(var(--radius) + 4px);
}

@layer base {

- {
  @apply border-border outline-ring/50;
  }
  body {
  @apply bg-background text-foreground;
  }
  h1, h2, h3, h4, h5, h6 {
  color: var(--heading);
  }
  }
