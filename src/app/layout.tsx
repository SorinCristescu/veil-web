import type { ReactNode } from "react";
import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { Hedvig_Letters_Serif, Hedvig_Letters_Sans, Space_Grotesk } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { LanguageProvider } from "@/components/language-provider";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const hedvigSerif = Hedvig_Letters_Serif({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-hedvig-serif",
  display: "swap",
});

const hedvigSans = Hedvig_Letters_Sans({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-hedvig-sans",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Veil — Reveal the city",
  description: "Outdoor AR escape games. Solve clues at real places and pull back the veil.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider signInUrl="/sign-in" signInFallbackRedirectUrl="/account">
      <html
        lang="en"
        className={`dark ${hedvigSerif.variable} ${hedvigSans.variable} ${spaceGrotesk.variable}`}
        suppressHydrationWarning
      >
        <body>
          <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} disableTransitionOnChange>
            <LanguageProvider>
              {children}
              <Toaster />
            </LanguageProvider>
          </ThemeProvider>
        </body>
      </html>
    </ClerkProvider>
  );
}
