"use client";

import { useState } from "react";

import { ASSISTANT_CAN_READ, ASSISTANT_CAN_WRITE, ASSISTANT_NEVER } from "@/lib/assistants";

export function Consent(props: { query: string; app: string; sendsTo: string; household: string; email: string; included: boolean }) {
  const [write, setWrite] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function answer(allow: boolean) {
    setBusy(true);
    setError("");
    const r = await fetch("/api/oauth/approve/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: props.query, allow, write }),
    }).catch(() => null);
    const body = (await r?.json().catch(() => null)) as { redirect?: string; error?: string } | null;
    if (body?.redirect) return window.location.assign(body.redirect);
    setBusy(false);
    setError(body?.error ?? "Couldn't connect. Try again.");
  }

  return (
    <div className="mt-4 grid gap-4">
      <h2 className="text-lg font-bold break-words">Connect {props.app}</h2>
      <p className="text-sm text-soft">
        To <span className="font-medium text-ink">{props.household}</span>, signed in as{" "}
        <span className="font-medium break-words text-ink">{props.email}</span>. You&rsquo;ll be sent back to{" "}
        <span className="font-medium break-words text-ink">{props.sendsTo}</span>.
      </p>
      <ul className="grid gap-2 rounded-xl bg-bg p-4 text-sm">
        <li>{ASSISTANT_CAN_READ}</li>
        <li className={write ? "" : "text-soft line-through"}>{ASSISTANT_CAN_WRITE}</li>
        <li className="text-soft">{ASSISTANT_NEVER}</li>
      </ul>
      {props.included ? (
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={write} onChange={(e) => setWrite(e.target.checked)} />
          Let It Add Things
        </label>
      ) : (
        <p className="text-sm">
          Connecting an assistant is on Household.{" "}
          <a className="font-semibold text-brand underline-offset-2 hover:underline" href="/household/#upgrade">
            See Household
          </a>
        </p>
      )}
      <p className="text-xs text-soft">
        Only connect an app you started this from. What it reads is handled under that app&rsquo;s own privacy policy. You can disconnect it
        any time in Settings.
      </p>
      <div className="flex gap-2">
        <button type="button" className="btn-primary flex-1" disabled={busy || !props.included} onClick={() => void answer(true)}>
          Allow
        </button>
        <button type="button" className="btn-ghost flex-1" disabled={busy} onClick={() => void answer(false)}>
          Don&rsquo;t Allow
        </button>
      </div>
      {error && (
        <p className="text-sm text-bad" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
