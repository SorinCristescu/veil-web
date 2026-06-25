import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isProtected = createRouteMatcher([
  "/studio(.*)",
  "/admin(.*)",
  "/account(.*)",
  "/merchant(.*)",
  "/settings(.*)",
  "/checkout(.*)",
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
});

export const config = {
  matcher: ["/((?!_next|.*\\..*).*)", "/(api|trpc)(.*)"],
};
