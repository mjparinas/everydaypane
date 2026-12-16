"use client";

import { useState } from "react";

import { ConfirmButton, Text } from "./fields";

// The connect form for a service a household joins by pasting its own key or sign-in (17TRACK, Rachio, Airthings,
// Blue Riiot), over the routes from `householdKeyRoutes` (src/server/householdKeyRoutes.ts): whether one is saved and
// what it sees, Disconnect, the fields, and Connect or Replace. The key is checked with the service before it's saved.

export interface KeyField {
  /** The field's name in the PUT body. */
  name: string;
  label: string;
  maxLength: number;
  password?: boolean;
  /** Sent as typed rather than trimmed (a password). */
  raw?: boolean;
}

export function KeyConnectForm({
  url,
  service,
  status,
  connectedNote,
  fields,
  replaceLabel,
  onSaved,
}: {
  /** The household route, `/api/household/<service>/`. */
  url: string;
  /** Named on Connect and Disconnect. */
  service: string;
  status: { configured: boolean; error?: string } | null;
  /** Said after "Connected." (what the key sees). */
  connectedNote: string;
  fields: KeyField[];
  /** Connect's label once one is saved ("Replace API Key"). */
  replaceLabel: string;
  /** Takes what the route answered after a save or a disconnect. */
  onSaved: (body: Record<string, unknown>) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const valueOf = (f: KeyField) => (f.raw ? (values[f.name] ?? "") : (values[f.name] ?? "").trim());

  async function send(method: "PUT" | "DELETE") {
    setBusy(true);
    setError("");
    const r = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      ...(method === "PUT" ? { body: JSON.stringify(Object.fromEntries(fields.map((f) => [f.name, valueOf(f)]))) } : {}),
    }).catch(() => null);
    const body = (await r?.json().catch(() => null)) as Record<string, unknown> | null;
    setBusy(false);
    if (!r?.ok) return setError(typeof body?.error === "string" && body.error ? body.error : "Couldn't save that. Try again.");
    setValues({});
    onSaved(body ?? {});
  }

  return (
    <>
      {!status ? (
        <p className="text-sm text-soft">Checking…</p>
      ) : status.configured ? (
        <>
          {status.error ? (
            <p className="text-sm text-bad">{status.error}</p>
          ) : (
            <p className="text-sm" role="status">
              Connected.{connectedNote ? ` ${connectedNote}` : ""}
            </p>
          )}
          <div className="justify-self-start">
            <ConfirmButton label={`Disconnect ${service}`} onConfirm={() => void send("DELETE")} />
          </div>
        </>
      ) : null}
      {fields.map((f) => (
        <Text
          key={f.name}
          label={f.label}
          type={f.password ? "password" : "text"}
          value={values[f.name] ?? ""}
          maxLength={f.maxLength}
          onChange={(v) => setValues((old) => ({ ...old, [f.name]: v }))}
        />
      ))}
      {error && <p className="text-sm text-bad">{error}</p>}
      <button
        type="button"
        className="btn-ghost justify-self-start"
        disabled={busy || fields.some((f) => !valueOf(f))}
        onClick={() => void send("PUT")}
      >
        {busy ? "Checking…" : status?.configured ? replaceLabel : `Connect ${service}`}
      </button>
    </>
  );
}
