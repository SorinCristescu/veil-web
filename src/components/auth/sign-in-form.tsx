"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSignIn } from "@clerk/nextjs";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import { Loader2 } from "lucide-react";
import { AuthShell, BottomGradient, LabelInputContainer } from "@/components/auth/auth-shell";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { useT } from "@/components/language-provider";

const SSO_CALLBACK = "/sso-callback";

export function SignInForm() {
  const t = useT();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isLoaded, signIn, setActive } = useSignIn();

  const [email, setEmail] = React.useState("");
  const [code, setCode] = React.useState("");
  const [pendingVerification, setPendingVerification] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  // Where to land after a successful sign-in (honours Clerk's redirect_url).
  const redirectTo = searchParams.get("redirect_url") || "/account";

  function reportError(err: unknown) {
    setError(
      isClerkAPIResponseError(err)
        ? err.errors[0]?.longMessage ?? err.errors[0]?.message ?? ""
        : t({ en: "Something went wrong. Please try again.", ro: "Ceva n-a mers. Încearcă din nou." }),
    );
  }

  // Step 1 — look up the account and email a one-time code.
  async function handleSendCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isLoaded || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const attempt = await signIn.create({ identifier: email });
      const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
      if (!factor || !("emailAddressId" in factor)) {
        setError(t({ en: "This email can't sign in with a code.", ro: "Acest email nu poate folosi un cod." }));
        return;
      }
      await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor.emailAddressId });
      setPendingVerification(true);
    } catch (err) {
      reportError(err);
    } finally {
      setSubmitting(false);
    }
  }

  // Step 2 — verify the code and open the session.
  async function handleVerify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isLoaded || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const result = await signIn.attemptFirstFactor({ strategy: "email_code", code });
      if (result.status === "complete") {
        await setActive({ session: result.createdSessionId });
        router.push(redirectTo);
      } else {
        setError(t({ en: "That code didn't work. Try again.", ro: "Codul nu a funcționat. Încearcă din nou." }));
      }
    } catch (err) {
      reportError(err);
    } finally {
      setSubmitting(false);
    }
  }

  function handleOAuth(strategy: "oauth_google") {
    if (!isLoaded || submitting) return;
    setError(null);
    void signIn.authenticateWithRedirect({
      strategy,
      redirectUrl: SSO_CALLBACK,
      redirectUrlComplete: redirectTo,
    });
  }

  if (pendingVerification) {
    return (
      <AuthShell
        title={t({ en: "Check your inbox", ro: "Verifică-ți emailul" })}
        subtitle={t({ en: `We sent a sign-in code to ${email}.`, ro: `Am trimis un cod de conectare la ${email}.` })}
      >
        <form onSubmit={handleVerify} className="flex flex-col gap-4">
          <LabelInputContainer className="items-center">
            <Label htmlFor="code">{t({ en: "Verification code", ro: "Cod de verificare" })}</Label>
            <InputOTP
              id="code"
              maxLength={6}
              autoFocus
              value={code}
              onChange={setCode}
              containerClassName="justify-center"
            >
              <InputOTPGroup>
                <InputOTPSlot index={0} className="h-12 w-12 text-base" />
                <InputOTPSlot index={1} className="h-12 w-12 text-base" />
                <InputOTPSlot index={2} className="h-12 w-12 text-base" />
                <InputOTPSlot index={3} className="h-12 w-12 text-base" />
                <InputOTPSlot index={4} className="h-12 w-12 text-base" />
                <InputOTPSlot index={5} className="h-12 w-12 text-base" />
              </InputOTPGroup>
            </InputOTP>
          </LabelInputContainer>

          {error ? (
            <p role="alert" className="font-[family-name:var(--font-grotesk)] text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="group/btn relative mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-4 font-[family-name:var(--font-grotesk)] text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
            {t({ en: "Verify & sign in", ro: "Verifică & conectează-te" })}
            <BottomGradient />
          </button>

          <button
            type="button"
            onClick={() => {
              setPendingVerification(false);
              setCode("");
              setError(null);
            }}
            className="font-[family-name:var(--font-grotesk)] text-sm text-muted-foreground transition-colors hover:text-primary"
          >
            {t({ en: "Use a different email", ro: "Folosește alt email" })}
          </button>
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={t({ en: "Welcome back", ro: "Bine ai revenit" })}
      subtitle={t({ en: "Sign in to reveal the city.", ro: "Conectează-te ca să dezvălui orașul." })}
    >
      <OAuthButtons
        onSelect={handleOAuth}
        disabled={!isLoaded || submitting}
        googleLabel={t({ en: "Continue with Google", ro: "Continuă cu Google" })}
      />

      <div className="my-6 flex items-center gap-3">
        <span className="h-px flex-1 bg-border" />
        <span className="font-[family-name:var(--font-grotesk)] text-xs uppercase tracking-wide text-muted-foreground">
          {t({ en: "or", ro: "sau" })}
        </span>
        <span className="h-px flex-1 bg-border" />
      </div>

      <form onSubmit={handleSendCode} className="flex flex-col gap-4">
        <LabelInputContainer>
          <Label htmlFor="email">{t({ en: "Email", ro: "Email" })}</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="h-11"
          />
        </LabelInputContainer>

        {/* Clerk requires this node to be present for bot protection. */}
        <div id="clerk-captcha" />

        {error ? (
          <p role="alert" className="font-[family-name:var(--font-grotesk)] text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={!isLoaded || submitting}
          className="group/btn relative mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-4 font-[family-name:var(--font-grotesk)] text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
          {t({ en: "Email me a code", ro: "Trimite-mi un cod" })}
          <BottomGradient />
        </button>
      </form>
    </AuthShell>
  );
}
