"use client";

import { AuthenticateWithRedirectCallback } from "@clerk/nextjs";
import { Loader2 } from "lucide-react";

/**
 * OAuth landing route. Clerk finalises the redirect-based sign-in/up here and
 * then forwards to `redirectUrlComplete` from the originating form.
 */
export default function SSOCallbackPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background">
      <Loader2 className="size-6 animate-spin text-muted-foreground" />
      <AuthenticateWithRedirectCallback />
    </main>
  );
}
