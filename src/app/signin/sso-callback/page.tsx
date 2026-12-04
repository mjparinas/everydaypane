"use client";

import { HandleSSOCallback, useClerk, useSignIn, useSignUp } from "@clerk/nextjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { NEXT_KEY, safeNext } from "../SignInForm";

// Finishes sign-in after the Cap system browser returns to everydaypane://sso-callback?ticket=…
// (minted by /signin/native-handoff/) or clerk://com.everydaypane.app.callback?rotating_token_nonce=….

const subscribeNoop = () => () => undefined;

function dest(): string {
  if (typeof window === "undefined") return "/app/";
  return safeNext(sessionStorage.getItem(NEXT_KEY)) ?? safeNext(new URLSearchParams(window.location.search).get("next")) ?? "/app/";
}

function parseCallbackSearch(search: string): { ticket: string | null; nonce: string | null; oauthError: string | null } {
  const params = new URLSearchParams(search);
  const ticket = params.get("ticket")?.trim() || null;
  const nonce = params.get("rotating_token_nonce")?.trim() || null;
  const oauthError = params.get("error_description")?.trim() || params.get("error")?.trim() || null;
  return { ticket, nonce, oauthError };
}

function NativeTicketCallback({ ticket }: { ticket: string }) {
  const clerk = useClerk();
  const { signIn } = useSignIn();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (!clerk.loaded || !signIn || started.current) return;
    started.current = true;

    const finishNav = () => {
      const next = dest();
      sessionStorage.removeItem(NEXT_KEY);
      window.location.replace(next);
    };

    void (async () => {
      try {
        if (clerk.session) {
          finishNav();
          return;
        }
        const { error: ticketError } = await signIn.ticket({ ticket });
        if (ticketError) throw new Error(ticketError.message);
        const done = await signIn.finalize({ navigate: finishNav });
        if (done.error) throw new Error(done.error.message);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Couldn't finish sign-in. Try again or use an email code.");
      }
    })();
  }, [clerk, signIn, ticket]);

  if (error) {
    return (
      <>
        <p className="text-sm text-bad" role="alert">
          {error}
        </p>
        <Link href="/signin/?next=%2Fapp%2F" className="btn-primary mt-2">
          Back to Sign In
        </Link>
      </>
    );
  }

  return <p className="text-sm text-soft">Finishing sign-in…</p>;
}

function NativeNonceCallback({ nonce }: { nonce: string }) {
  const router = useRouter();
  const clerk = useClerk();
  const { signUp } = useSignUp();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (!clerk.loaded || !clerk.client || !signUp || started.current) return;
    started.current = true;

    const finishNav = () => {
      const next = dest();
      sessionStorage.removeItem(NEXT_KEY);
      // Full document navigation guarantees the fresh Clerk session cookie is sent on the first request.
      window.location.replace(next);
    };

    void (async () => {
      try {
        const reloaded = await clerk.client.signIn.reload({ rotatingTokenNonce: nonce });
        const future = reloaded.__internal_future;
        const transferable = future.firstFactorVerification.status === "transferable";

        if (transferable) {
          const created = await signUp.create({ transfer: true });
          if (created.error) throw new Error(created.error.message);
          if (signUp.createdSessionId) {
            const done = await signUp.finalize({ navigate: finishNav });
            if (done.error) throw new Error(done.error.message);
            return;
          }
          if (signUp.status === "missing_requirements") {
            router.replace("/signin/?intent=signup");
            return;
          }
        }

        if (future.createdSessionId) {
          const done = await future.finalize({ navigate: finishNav });
          if (done.error) throw new Error(done.error.message);
          return;
        }

        if (future.existingSession) {
          await clerk.setActive({ session: future.existingSession.sessionId });
          finishNav();
          return;
        }

        if (clerk.session) {
          finishNav();
          return;
        }

        setError("Google sign-in didn't finish. Try again or use an email code.");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Google sign-in failed. Try email instead.");
      }
    })();
  }, [clerk, nonce, router, signUp]);

  if (error) {
    return (
      <>
        <p className="text-sm text-bad" role="alert">
          {error}
        </p>
        <Link href="/signin/?next=%2Fapp%2F" className="btn-primary mt-2">
          Back to Sign In
        </Link>
      </>
    );
  }

  return <p className="text-sm text-soft">Finishing sign-in…</p>;
}

export default function SsoCallbackPage() {
  const router = useRouter();
  const clientSearch = useSyncExternalStore(
    subscribeNoop,
    () => window.location.search,
    () => null,
  );

  if (clientSearch === null) {
    return (
      <main className="mx-auto flex min-h-[40vh] max-w-md flex-col items-center justify-center gap-3 px-6 py-16 text-center">
        <p className="text-sm text-soft">Finishing sign-in…</p>
      </main>
    );
  }

  const { ticket, nonce, oauthError } = parseCallbackSearch(clientSearch);

  if (oauthError) {
    return (
      <main className="mx-auto flex min-h-[40vh] max-w-md flex-col items-center justify-center gap-3 px-6 py-16 text-center">
        <p className="text-sm text-bad" role="alert">
          {oauthError}
        </p>
        <Link href="/signin/?next=%2Fapp%2F" className="btn-primary mt-2">
          Back to Sign In
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-[40vh] max-w-md flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      {ticket ? (
        <NativeTicketCallback ticket={ticket} />
      ) : nonce ? (
        <NativeNonceCallback nonce={nonce} />
      ) : (
        <>
          <p className="text-sm text-soft">Finishing sign-in…</p>
          <HandleSSOCallback
            navigateToApp={({ decorateUrl }) => {
              const next = dest();
              sessionStorage.removeItem(NEXT_KEY);
              const url = decorateUrl(next);
              if (url.startsWith("http") || url.includes("#")) window.location.replace(url);
              else router.replace(url);
            }}
            navigateToSignIn={() => router.replace("/signin/")}
            navigateToSignUp={() => router.replace("/signin/?intent=signup")}
          />
        </>
      )}
    </main>
  );
}
