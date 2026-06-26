import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const isProtected = createRouteMatcher([
  "/studio(.*)",
  "/admin(.*)",
  "/account(.*)",
  "/merchant(.*)",
  "/settings(.*)",
  "/notifications(.*)",
  "/checkout(.*)",
]);

// Paths a signed-in but not-yet-onboarded user may still reach (so onboarding
// itself, auth callbacks and APIs are never trapped behind the gate).
const isOnboardingExempt = createRouteMatcher([
  "/onboarding(.*)",
  "/sso-callback(.*)",
  "/sign-in(.*)",
  "/api(.*)",
]);

export default clerkMiddleware(async (auth, req) => {
  if (isProtected(req)) {
    // Redirect unauthenticated users to our custom /sign-in (not Clerk's hosted
    // page), preserving where they were headed so they return after signing in.
    const returnTo = req.nextUrl.pathname + req.nextUrl.search;
    await auth.protect({
      unauthenticatedUrl: new URL(
        `/sign-in?redirect_url=${encodeURIComponent(returnTo)}`,
        req.url,
      ).toString(),
    });
  }

  // Force first-time onboarding: any signed-in user whose token says they have
  // not onboarded is sent to /onboarding (except on exempt paths). The claim
  // comes from publicMetadata via the session-token `metadata` claim.
  const { userId, sessionClaims } = await auth();
  if (userId && !isOnboardingExempt(req)) {
    const onboarded = (sessionClaims?.metadata as { onboarded?: boolean } | undefined)?.onboarded;
    if (!onboarded) {
      return NextResponse.redirect(new URL("/onboarding", req.url));
    }
  }
});

export const config = {
  matcher: ["/((?!_next|.*\\..*).*)", "/(api|trpc)(.*)"],
};
