"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";

import { ConfirmButton, Section, Text, Toggle } from "./fields";
import { PersonSelect } from "./PeoplePanel";
import { useAdmin } from "./store";

// One panel for every calendar account connected with OAuth (Google Calendar, Microsoft 365): connect once, then pick
// which of its calendars the calendar widgets show, in what colour and under what name. The token stays on the server;
// this panel only learns whether it's set.

interface Status {
  configured: boolean;
  connected: boolean;
  calendars: { id: string; name: string; color: string; primary: boolean }[];
  expired?: boolean;
  error?: string;
}

type CalendarChange = { enabled?: boolean; color?: string; name?: string; personId?: string };

export interface CalendarAccountPanelProps {
  /** The `config.integrations` key, the `/api/household/<provider>/` and `/api/<provider>/connect/` path segment, and
   * the `?<provider>=` result its OAuth callback sends back. */
  provider: "google" | "microsoft";
  /** Section title and the name used in messages ("Google Calendar", "Microsoft 365"). */
  title: string;
  /** Results named by the callback's `?<provider>=` query. */
  results: Record<string, string>;
  /** Shown when the server has no OAuth client for the provider. */
  notConfigured: ReactNode;
  /** Shown above Connect, depending on whether a previous connection expired. */
  connectHint: (expired: boolean) => string;
}

const noop = () => () => undefined;

export function CalendarAccountPanel({ provider, title, results, notConfigured, connectHint }: CalendarAccountPanelProps) {
  const calendars = useAdmin((s) => s.config.integrations[provider].calendars);
  const edit = useAdmin((s) => s.edit);
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState("");
  const result = useSyncExternalStore(
    noop,
    () => new URLSearchParams(window.location.search).get(provider) ?? "",
    () => "",
  );
  const statusUrl = `/api/household/${provider}/`;
  const connectUrl = `/api/${provider}/connect/`;

  useEffect(() => {
    let live = true;
    fetchStatus(statusUrl).then(
      (s) => live && setStatus(s),
      () => live && setError(`Couldn't check ${title}.`),
    );
    return () => {
      live = false;
    };
  }, [statusUrl, title]);

  async function disconnect() {
    const r = await fetch(statusUrl, { method: "DELETE" });
    if (!r.ok) return setError(`Couldn't disconnect ${title}.`);
    setStatus(await fetchStatus(statusUrl).catch(() => null));
  }

  function setCalendar(id: string, change: CalendarChange) {
    const known = status?.calendars.find((c) => c.id === id);
    edit((c) => {
      const list = c.integrations[provider].calendars;
      const existing = list.find((x) => x.id === id);
      if (existing) Object.assign(existing, change);
      else if (known && list.length < 50) list.push({ id, name: known.name, color: known.color, enabled: false, ...change });
    });
  }

  // Calendars from the account, plus any saved ones the account no longer lists (so they can be switched off).
  const rows = status
    ? [
        ...status.calendars.map((g) => {
          const saved = calendars.find((c) => c.id === g.id);
          // The saved name is what the wall shows. One still equal to the calendar's id (a Google primary calendar's email)
          // reads as the account's own name, as it does on the wall (calendarName in src/server/google.ts).
          const label = saved && saved.name !== g.id ? saved.name : g.name;
          return {
            id: g.id,
            name: g.name,
            label,
            color: saved?.color ?? g.color,
            enabled: saved?.enabled ?? false,
            gone: false,
            personId: saved?.personId,
          };
        }),
        ...calendars.filter((c) => !status.calendars.some((g) => g.id === c.id)).map((c) => ({ ...c, label: c.name, gone: true })),
      ]
    : [];

  return (
    <Section title={title}>
      {results[result] && (
        <p className="rounded-xl bg-bg p-3 text-sm" role="status">
          {results[result]}
        </p>
      )}
      {error && <p className="text-sm text-bad">{error}</p>}
      {!status ? (
        !error && <p className="text-sm text-soft">Checking…</p>
      ) : !status.configured ? (
        <p className="text-sm text-soft">{notConfigured}</p>
      ) : !status.connected ? (
        <>
          <p className="text-sm text-soft">{connectHint(!!status.expired)}</p>
          <a className="btn-primary justify-self-start" href={connectUrl}>
            Connect {title}
          </a>
        </>
      ) : (
        <>
          {status.error && <p className="text-sm text-bad">{status.error}</p>}
          <div className="grid gap-2">
            {rows.map((r) => (
              <div key={r.id} className="flex items-center gap-3">
                <input
                  type="color"
                  aria-label={`Colour for ${r.name}`}
                  className="h-9 w-10 flex-none cursor-pointer rounded-lg border border-line bg-panel p-0.5"
                  value={r.color}
                  onChange={(e) => setCalendar(r.id, { color: e.target.value.toLowerCase() })}
                />
                <div className="grid min-w-0 flex-1 gap-1">
                  <Toggle
                    label={r.gone ? `${r.name} (no longer in the account)` : r.name}
                    checked={r.enabled}
                    onChange={(v) => setCalendar(r.id, { enabled: v })}
                  />
                  {r.enabled && (
                    <Text
                      label="Name on the Wall"
                      value={r.label}
                      maxLength={60}
                      placeholder={r.name}
                      onChange={(v) => setCalendar(r.id, { name: v })}
                    />
                  )}
                  {r.enabled && <PersonSelect value={r.personId} onChange={(personId) => setCalendar(r.id, { personId })} />}
                </div>
              </div>
            ))}
            {!rows.length && <p className="text-sm text-soft">This account has no calendars.</p>}
          </div>
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            <a className="btn-ghost" href={connectUrl}>
              Use Another Account
            </a>
            <ConfirmButton label="Disconnect" onConfirm={() => void disconnect()} />
          </div>
        </>
      )}
    </Section>
  );
}

async function fetchStatus(url: string): Promise<Status> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as Status;
}
