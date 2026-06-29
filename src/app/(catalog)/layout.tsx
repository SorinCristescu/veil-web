import type { ReactNode } from "react";
import { SiteHeader } from "@/components/marketing/site-header";
import { SiteFooter } from "@/components/marketing/site-footer";
import "@/components/marketing/landing.css";
import "@/components/catalog/catalog.css";

export default function CatalogLayout({ children }: { children: ReactNode }) {
  return (
    <div className="cat-route">
      <SiteHeader />
      <div className="veil-landing cat-page">{children}</div>
      <SiteFooter />
    </div>
  );
}
