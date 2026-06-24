import type { NextConfig } from "next";

// Allow next/image to load covers from the public R2 domain (derived from env).
function r2RemotePatterns(): NonNullable<NextConfig["images"]>["remotePatterns"] {
  const base = process.env.R2_PUBLIC_BASE_URL;
  if (!base) return [];
  try {
    const u = new URL(base);
    return [{ protocol: u.protocol.replace(":", "") as "http" | "https", hostname: u.hostname }];
  } catch {
    return [];
  }
}

const nextConfig: NextConfig = {
  images: {
    remotePatterns: r2RemotePatterns(),
  },
};

export default nextConfig;
