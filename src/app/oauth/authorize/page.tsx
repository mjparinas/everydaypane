import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { Wordmark } from "@/components/Wordmark";
import { signInHref } from "@/lib/site";
import { accountById } from "@/server/accounts";
import { checkAuthorize } from "@/server/assistantAuthorize";
import { currentHouseholdSession, SESSION_COOKIE } from "@/server/auth";
import { rateLimit } from "@/server/db";
import { clientIp } from "@/server/http";
import { assistantsOn } from "@/server/oauthHttp";

import { Consent } from "./Consent";

// Where an assistant sends someone to sign in and say yes. Only reached from the assistant's own "Connect".

export const metadata: Metadata = { title: "Connect an Assistant", robots: { index: false, follow: false } };

export default async function AuthorizePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await assistantsOn())) notFound();
  const query = new URLSearchParams(
    Object.entries(await searchParams).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])),
  ).toString();
  // Looking an app up can mean fetching its document, and this page needs no sign-in.
  const ip = clientIp(new Request("http://localhost", { headers: await headers() }));
  if (!(await rateLimit(`oauth-authorize:${ip}`, 60, 60 * 60_000))) {
    return (
      <Shell>
        <h2 className="mt-4 text-lg font-bold">Too Many Tries</h2>
        <p className="mt-2 text-sm text-soft">Wait a little, then start again from your assistant.</p>
      </Shell>
    );
  }
  const check = await checkAuthorize(new URLSearchParams(query));
  // A link, not a redirect: anyone can register an app, so this page mustn't forward people on its own.
  if (check.kind === "error") {
    return (
      <Shell>
        <h2 className="mt-4 text-lg font-bold">Can&rsquo;t Connect</h2>
        <p className="mt-2 text-sm text-soft">
          That app sent an incomplete request. You can go back to{" "}
          <a className="font-semibold break-words text-brand underline" href={check.redirect}>
            {new URL(check.redirect).hostname}
          </a>{" "}
          and try again.
        </p>
      </Shell>
    );
  }
  if (check.kind === "refused") {
    return (
      <Shell>
        <h2 className="mt-4 text-lg font-bold">Can&rsquo;t Connect</h2>
        <p className="mt-2 text-sm text-soft">{check.reason} Start again from your assistant&rsquo;s connector settings.</p>
      </Shell>
    );
  }

  const jar = await cookies();
  const session = await currentHouseholdSession(jar.get(SESSION_COOKIE)?.value);
  if (!session) redirect(signInHref(`/oauth/authorize/?${query}`));
  const account = await accountById(session.accountId);
  const { client, redirectUri } = check.request;
  const host = new URL(redirectUri).hostname;

  return (
    <Shell>
      <Consent
        query={query}
        app={client.name}
        sendsTo={host === "localhost" || host === "127.0.0.1" ? "a program on this computer" : host}
        household={account?.name ?? "your household"}
        email={session.email}
        included={account?.plan === "paid"}
      />
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-bg px-4 py-10">
      <div className="card w-full max-w-md">
        <h1>
          <Wordmark height={34} />
        </h1>
        {children}
      </div>
    </main>
  );
}
