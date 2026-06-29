"use client";

import Image from "next/image";
import { useT } from "@/components/language-provider";
import { StoreBadges } from "@/components/marketing/store-badges";

export function FinalCtaSection() {
  const t = useT();
  return (
    <section className="final" id="download">
      <div className="wrap">
        <Image className="mark logo-dark" src="/brand/veil-wordmark-dark.png" alt="Veil" width={463} height={492} />
        <Image className="mark logo-light" src="/brand/veil-wordmark-light.png" alt="Veil" width={463} height={492} />
        <h2 className="reveal">
          <span style={{ display: "block" }}>{t({ en: "The city is waiting.", ro: "Orașul așteaptă." })}</span>
          <span style={{ display: "block", color: "var(--l-primary)" }}>{t({ en: "Reveal it.", ro: "Dezvăluie-l." })}</span>
        </h2>
        <div className="final-cta reveal">
          <StoreBadges />
        </div>
      </div>
    </section>
  );
}
