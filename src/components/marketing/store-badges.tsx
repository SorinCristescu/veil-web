"use client";

import { useT } from "@/components/language-provider";

export function StoreBadges() {
  const t = useT();
  return (
    <div className="badges">
      <a className="badge" href="#download">
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d="M16.4 12.7c0-2 1.6-3 1.7-3-.9-1.4-2.4-1.6-2.9-1.6-1.2-.1-2.4.7-3 .7-.6 0-1.6-.7-2.6-.7-1.3 0-2.6.8-3.3 2-1.4 2.5-.4 6.1 1 8.1.7 1 1.4 2.1 2.5 2 1-.1 1.3-.6 2.5-.6s1.5.6 2.6.6 1.7-1 2.4-2c.7-1.1 1-2.2 1-2.3 0 0-1.9-.7-2-2.7zM14.6 5.6c.5-.7.9-1.6.8-2.6-.8 0-1.7.5-2.3 1.2-.5.6-.9 1.5-.8 2.4.9.1 1.8-.4 2.3-1z" />
        </svg>
        <span className="bt">
          <small>{t({ en: "Download on the", ro: "Descarcă din" })}</small>
          <span>App Store</span>
        </span>
      </a>
      <a className="badge" href="#download">
        <svg viewBox="0 0 24 24">
          <path d="M3.6 2.3c-.2.2-.3.5-.3.9v17.6c0 .4.1.7.3.9l9.3-9.7-9.3-9.7z" fill="#34A853" />
          <path d="M16.3 8.4 12.9 12l3.4 3.6 4-2.3c.7-.4.7-1.4 0-1.8l-4-2.3z" fill="#FBBC04" />
          <path d="m12.9 12-9.3 9.7c.3.3.8.4 1.3.1l11.4-6.2L12.9 12z" fill="#EA4335" />
          <path d="M12.9 12 16.3 8.4 4.9 2.2c-.5-.3-1-.2-1.3.1L12.9 12z" fill="#4285F4" />
        </svg>
        <span className="bt">
          <small>{t({ en: "Get it on", ro: "Disponibil pe" })}</small>
          <span>Google Play</span>
        </span>
      </a>
    </div>
  );
}
