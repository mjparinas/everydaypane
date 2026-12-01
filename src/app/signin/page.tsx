import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";

import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Wordmark } from "@/components/Wordmark";
import { inNativeApp } from "@/lib/nativeApp";
import { signInHref, signUpHref } from "@/lib/site";

import { SignInForm, type SignInIntent } from "./SignInForm";

export const metadata: Metadata = { title: "Sign In" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ intent?: string; next?: string }> }) {
  const sp = await searchParams;
  const intent: SignInIntent = sp.intent === "signup" ? "signup" : "signin";
  const signup = intent === "signup";
  const next = typeof sp.next === "string" ? sp.next : undefined;
  const ua = (await headers()).get("user-agent") ?? "";
  const native = inNativeApp(ua);
  const signInLink = signInHref(next ?? (native ? "/app/" : "/household/"), ua);
  const signUpLink = signUpHref(next ?? (native ? "/app/" : "/household/"), ua);

  if (native) {
    return (
      <div className="flex min-h-dvh flex-col bg-[#19191d] text-white">
        <main className="grid flex-1 place-items-center px-6 py-10">
          <div className="w-full max-w-[400px]">
            <h1 className="text-center text-[22px] font-bold tracking-tight text-white">
              {signup ? "Create your account" : "Sign in to everydaypane"}
            </h1>
            <p className="mt-1.5 text-center text-sm text-[#a1a1aa]">
              {signup ? "Welcome! Please fill in the details to get started." : "Welcome back! Please sign in to continue"}
            </p>
            <SignInForm intent={intent} next={next} nativeLayout />
            <p className="mt-6 text-center text-sm text-[#9ca3af]">
              {signup ? (
                <>
                  Already have an account?{" "}
                  <Link href={signInLink} className="font-medium text-[#7c5cff] hover:underline">
                    Sign in
                  </Link>
                </>
              ) : (
                <>
                  Don’t have an account?{" "}
                  <Link href={signUpLink} className="font-medium text-[#7c5cff] hover:underline">
                    Sign up
                  </Link>
                </>
              )}
            </p>
            <p className="mt-8 flex items-center justify-center gap-1.5 text-xs text-[#8b8b96]">
              <span>Secured by</span>
              <span className="inline-flex items-center gap-1 font-semibold tracking-tight text-[#b4b4be]">
                <svg viewBox="0 0 24 24" className="size-3.5" fill="currentColor" aria-hidden>
                  <circle cx="12" cy="12" r="3.5" />
                  <path d="M12 2.5a9.5 9.5 0 1 0 6.72 16.22l-2.48-2.48A6 6 0 1 1 16.24 7.76l2.48-2.48A9.47 9.47 0 0 0 12 2.5Z" />
                </svg>
                clerk
              </span>
            </p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="site flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="grid flex-1 place-items-center px-4 py-12">
        <div className="card w-full max-w-sm">
          <h1>
            <Wordmark height={36} />
          </h1>
          <p className="mt-3 text-soft">
            {signup
              ? "Create a free household. We’ll email you a one-time code — no card needed."
              : "We’ll email you a one-time code to sign in."}
          </p>
          <SignInForm intent={intent} next={next} />
          {signup ? (
            <p className="mt-4 text-sm text-soft">
              Already have a household?{" "}
              <Link href={signInLink} className="font-semibold text-brand hover:underline">
                Sign In
              </Link>
            </p>
          ) : (
            <p className="mt-4 text-sm text-soft">
              New here?{" "}
              <Link href={signUpLink} className="font-semibold text-brand hover:underline">
                Start a Free Trial
              </Link>
            </p>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
