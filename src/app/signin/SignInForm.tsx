"use client";

import { useAuth, useSignIn, useSignUp } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { inNativeApp, nativePlatform } from "@/lib/nativeApp";
import { NATIVE_AUTH_SCHEME, NATIVE_SSO_HANDOFF, openNativeAuthSession } from "@/lib/nativeAuth";

const NEXT_KEY = "ep_signin_next";

/** Same-origin relative path only (open redirect guard). */
export function safeNext(raw: string | null): string | null {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("://")) return null;
  return raw;
}

export type SignInIntent = "signin" | "signup";

function rememberNext(forcedNext?: string) {
  const next = safeNext(forcedNext ?? (typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("next") : null));
  if (next) sessionStorage.setItem(NEXT_KEY, next);
}

function destAfterSignIn(): string {
  return safeNext(sessionStorage.getItem(NEXT_KEY)) ?? "/household/";
}

function navigateHome(router: ReturnType<typeof useRouter>) {
  const next = destAfterSignIn();
  sessionStorage.removeItem(NEXT_KEY);
  // App Router's router.replace drops fragments; keep /app/#shopping after sign-in.
  if (next.includes("#")) {
    window.location.replace(next);
    return;
  }
  router.replace(next);
}

/** AUTH_TEST_MODE / builds without Clerk keys — signed test cookie via `/api/auth/test-signin/`. */
function TestSignInForm({ next: forcedNext, intent = "signin" }: { next?: string; intent?: SignInIntent }) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "sending" | "error"; message?: string }>({ kind: "idle" });
  const signup = intent === "signup";

  useEffect(() => {
    rememberNext(forcedNext);
  }, [forcedNext]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState({ kind: "sending" });
    const r = await fetch("/api/auth/test-signin/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, name: name.trim() || undefined, intent }),
    });
    const res = (await r.json().catch(() => ({}))) as { error?: string; redirect?: string };
    if (!r.ok) {
      setState({ kind: "error", message: res.error ?? "Something went wrong." });
      return;
    }
    // The API sets the session cookie. Request a fresh document with it after sign-in.
    window.location.replace(safeNext(res.redirect ?? null) ?? destAfterSignIn());
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="mt-6 grid gap-3">
      {signup ? (
        <label className="grid gap-1 text-sm font-medium">
          Household Name
          <input
            className="field"
            type="text"
            name="name"
            autoComplete="organization"
            maxLength={80}
            placeholder="Home"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
      ) : null}
      <label className="grid gap-1 text-sm font-medium">
        Email
        <input className="field" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <button className="btn-primary" disabled={state.kind === "sending"}>
        {state.kind === "sending" ? "Sending…" : signup ? "Create Free Household" : "Sign In"}
      </button>
      {state.kind === "error" && (
        <p className="text-sm text-bad" role="alert">
          {state.message}
        </p>
      )}
    </form>
  );
}

type Phase = "email" | "code" | "sending" | "error";

/** Clerk Core 3 / Future API: email one-time codes + mobile browser handoff. */
function ClerkSignInForm({
  next: forcedNext,
  intent = "signin",
  nativeLayout = false,
}: {
  next?: string;
  intent?: SignInIntent;
  nativeLayout?: boolean;
}) {
  const router = useRouter();
  const { isLoaded: authLoaded, isSignedIn } = useAuth();
  const { signIn, fetchStatus: signInFetch } = useSignIn();
  const { signUp, fetchStatus: signUpFetch } = useSignUp();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [phase, setPhase] = useState<Phase>("email");
  const [flow, setFlow] = useState<"signin" | "signup">(intent === "signup" ? "signup" : "signin");
  const [message, setMessage] = useState<string | undefined>();
  const signup = intent === "signup";
  const busy = signInFetch === "fetching" || signUpFetch === "fetching" || phase === "sending";

  useEffect(() => {
    rememberNext(forcedNext);
  }, [forcedNext]);

  useEffect(() => {
    if (!authLoaded || !isSignedIn) return;
    navigateHome(router);
  }, [authLoaded, isSignedIn, router]);

  async function finalizeSignIn() {
    if (!signIn) return;
    if (signIn.status === "complete") {
      await signIn.finalize({
        navigate: () => {
          navigateHome(router);
        },
      });
    }
  }

  async function finalizeSignUp() {
    if (!signUp) return;
    if (signUp.status === "complete") {
      await signUp.finalize({
        navigate: () => {
          navigateHome(router);
        },
      });
    }
  }

  function clerkError(result: unknown, fallback: string): Error | null {
    if (!result || typeof result !== "object") return null;
    const err = (result as { error?: { message?: string } | null }).error;
    return err ? new Error(err.message || fallback) : null;
  }

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    if (!signIn || !signUp) return;
    setPhase("sending");
    setMessage(undefined);
    const address = email.trim().toLowerCase();
    try {
      if (signup || flow === "signup") {
        const { error } = await signUp.create({
          emailAddress: address,
          unsafeMetadata: { householdName: name.trim() || "Home" },
        });
        if (error) throw new Error(error.message);
        const sent = await signUp.verifications.sendEmailCode();
        const sendErr = clerkError(sent, "Couldn't send a code. Try again.");
        if (sendErr) throw sendErr;
        setFlow("signup");
      } else {
        const { error } = await signIn.create({ identifier: address });
        if (error) {
          // Likely no account — start signup so Start free / first visit still works.
          const created = await signUp.create({
            emailAddress: address,
            unsafeMetadata: { householdName: name.trim() || "Home" },
          });
          if (created.error) throw new Error(created.error.message);
          const sent = await signUp.verifications.sendEmailCode();
          const sendErr = clerkError(sent, "Couldn't send a code. Try again.");
          if (sendErr) throw sendErr;
          setFlow("signup");
        } else {
          const sent = await signIn.emailCode.sendCode({ emailAddress: address });
          const sendErr = clerkError(sent, "Couldn't send a code. Try again.");
          if (sendErr) throw sendErr;
          setFlow("signin");
        }
      }
      setPhase("code");
      setMessage("Check your email for a one-time code.");
    } catch (err) {
      setPhase("error");
      setMessage(err instanceof Error ? err.message : "Couldn't send a code. Try again.");
    }
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    if (!signIn || !signUp) return;
    setPhase("sending");
    setMessage(undefined);
    try {
      if (flow === "signup") {
        const verified = await signUp.verifications.verifyEmailCode({ code: code.trim() });
        const verifyErr = clerkError(verified, "Wrong code. Try again.");
        if (verifyErr) throw verifyErr;
        await finalizeSignUp();
        if (signUp.status !== "complete") {
          setPhase("error");
          setMessage("Couldn't finish signup. Try again.");
        }
        return;
      }
      const verified = await signIn.emailCode.verifyCode({ code: code.trim() });
      const verifyErr = clerkError(verified, "Wrong code. Try again.");
      if (verifyErr) throw verifyErr;
      await finalizeSignIn();
      if (signIn.status !== "complete") {
        setPhase("error");
        setMessage("Couldn't finish sign-in. Try again.");
      }
    } catch (err) {
      setPhase("code");
      setMessage(err instanceof Error ? err.message : "Wrong code. Try again.");
    }
  }

  /**
   * Google blocks OAuth in the Cap WebView, and Clerk's web SDK cannot reliably cross the
   * WebView/browser cookie boundary with `clerk://` + `rotating_token_nonce`. Instead, open
   * `/signin/native-handoff/` in Chrome Custom Tabs / Safari: Clerk's normal web Account Portal
   * signs the user in there, our server mints a short-lived single-use Clerk sign-in ticket, and
   * `everydaypane://sso-callback?ticket=…` brings them back to `/signin/sso-callback/` to finish.
   */
  async function continueWithGoogle() {
    if (!inNativeApp()) return;
    rememberNext(forcedNext);
    setPhase("sending");
    setMessage(undefined);
    try {
      const platform = nativePlatform();
      const handoffUrl = platform ? `${NATIVE_SSO_HANDOFF}?platform=${platform}` : NATIVE_SSO_HANDOFF;
      const opened = await openNativeAuthSession(handoffUrl, NATIVE_AUTH_SCHEME);
      if (!opened) {
        setPhase("email");
        setMessage("Sign-in was cancelled.");
        return;
      }
      setPhase("email");
      setMessage("Finish signing in in your browser, then tap Continue to Everydaypane.");
    } catch (err) {
      setPhase("error");
      const raw = err instanceof Error ? err.message : "Couldn't open the sign-in browser. Try email instead.";
      setMessage(raw);
    }
  }

  const dark = nativeLayout;
  const inputClass = dark
    ? "h-11 w-full rounded-lg border border-[#383842] bg-[#24242a] px-3.5 text-sm text-white placeholder:text-[#8b8b96] outline-none transition focus:border-[#7c5cff] focus:ring-2 focus:ring-[#7c5cff]/30"
    : "field";
  const primaryBtnClass = dark
    ? "flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-b from-[#7b4dff] to-[#6838f5] px-4 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition hover:brightness-110 disabled:opacity-60"
    : "btn-primary";
  const oauthBtnClass =
    "flex h-11 items-center justify-center gap-2.5 rounded-lg border border-[#32323c] bg-[#212126] px-4 text-sm font-medium text-[#e4e4e7] transition hover:bg-[#2a2a31] disabled:opacity-60";

  if (phase === "code") {
    return (
      <form onSubmit={(e) => void verifyCode(e)} className="mt-7 grid gap-4">
        <p
          className={dark ? "rounded-lg border border-[#32323c] bg-[#212126] p-3.5 text-sm text-[#d4d4d8]" : "rounded-xl bg-bg p-4 text-sm"}
          role="status"
        >
          {message ?? "Enter the code we emailed you."}
        </p>
        <label className={dark ? "grid gap-1.5 text-sm font-medium text-white" : "grid gap-1 text-sm font-medium"}>
          Verification code
          <input
            className={inputClass}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="Enter the 6-digit code"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </label>
        <button className={primaryBtnClass} disabled={busy}>
          <span>{busy ? "Verifying…" : "Continue"}</span>
          {dark && !busy ? (
            <svg viewBox="0 0 12 12" className="size-2.5" fill="currentColor" aria-hidden>
              <path d="M3 2l6 4-6 4V2z" />
            </svg>
          ) : null}
        </button>
        <button
          type="button"
          className={dark ? "text-sm font-medium text-[#7c5cff] hover:underline" : "text-sm font-semibold text-brand"}
          onClick={() => setPhase("email")}
        >
          Use a different email
        </button>
      </form>
    );
  }

  const showNativeOAuth = dark || inNativeApp();

  return (
    <form onSubmit={(e) => void sendCode(e)} className={dark ? "mt-7 grid gap-4" : "mt-6 grid gap-3"}>
      {showNativeOAuth ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className={oauthBtnClass} disabled={busy} onClick={() => void continueWithGoogle()}>
              <svg viewBox="0 0 24 24" className="size-[18px] text-white" fill="currentColor" aria-hidden>
                <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
              </svg>
              <span>Apple</span>
            </button>
            <button type="button" className={oauthBtnClass} disabled={busy} onClick={() => void continueWithGoogle()}>
              <svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden>
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              <span>Google</span>
            </button>
          </div>
          <div className="my-1 flex items-center gap-3">
            <span className={dark ? "h-px flex-1 bg-[#2c2c35]" : "h-px flex-1 bg-line"} />
            <span className={dark ? "text-xs text-[#9ca3af]" : "text-xs text-soft"}>or</span>
            <span className={dark ? "h-px flex-1 bg-[#2c2c35]" : "h-px flex-1 bg-line"} />
          </div>
        </>
      ) : null}
      {signup ? (
        <label className={dark ? "grid gap-1.5 text-sm font-medium text-white" : "grid gap-1 text-sm font-medium"}>
          Household Name
          <input
            className={inputClass}
            type="text"
            name="name"
            autoComplete="organization"
            maxLength={80}
            placeholder="Home"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
      ) : null}
      <label className={dark ? "grid gap-1.5 text-sm font-medium text-white" : "grid gap-1 text-sm font-medium"}>
        {dark ? "Email address" : "Email"}
        <input
          className={inputClass}
          type="email"
          required
          autoComplete="email"
          placeholder={dark ? "Enter your email address" : undefined}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      <div id="clerk-captcha" />
      <button className={primaryBtnClass} disabled={busy}>
        {dark ? (
          <>
            <span>{busy ? "Sending…" : "Continue"}</span>
            {!busy ? (
              <svg viewBox="0 0 12 12" className="size-2.5" fill="currentColor" aria-hidden>
                <path d="M3 2l6 4-6 4V2z" />
              </svg>
            ) : null}
          </>
        ) : busy ? (
          "Sending…"
        ) : signup ? (
          "Create Free Household"
        ) : (
          "Email Me a Code"
        )}
      </button>
      {phase === "error" && message ? (
        <p className={dark ? "text-sm text-[#f87171]" : "text-sm text-bad"} role="alert">
          {message}
        </p>
      ) : message ? (
        <p className={dark ? "text-sm text-[#a1a1aa]" : "text-sm text-soft"} role="status">
          {message}
        </p>
      ) : null}
    </form>
  );
}

/**
 * Clerk email one-time code when configured; otherwise the AUTH_TEST_MODE test cookie form.
 */
export function SignInForm(props: { next?: string; intent?: SignInIntent; nativeLayout?: boolean } = {}) {
  const clerkReady = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith("pk_"));
  return clerkReady ? <ClerkSignInForm {...props} /> : <TestSignInForm {...props} />;
}

export { NEXT_KEY };
