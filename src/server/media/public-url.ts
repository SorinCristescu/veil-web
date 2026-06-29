import { requireEnv } from "@/env";

/** Build the public CDN URL for an R2 object key. */
export function publicMediaUrl(r2Key: string): string {
  const base = requireEnv("R2_PUBLIC_BASE_URL").replace(/\/+$/, "");
  const key = r2Key.replace(/^\/+/, "");
  return `${base}/${key}`;
}
