"use client";

import type { ReactNode } from "react";

import { ConfirmButton } from "./fields";

// One card per service connected with OAuth from Settings (Spotify and Sonos under Music; Nest, ecobee, SmartThings and
// Philips Hue under Smart Home): what the callback said, whether the server has an app for it, Connect, and once
// connected, Use Another Account and Disconnect.

export interface OAuthServiceStatus {
  configured: boolean;
  connected: boolean;
  expired?: boolean;
  error?: string;
}

const RESULTS: Record<string, string> = {
  cancelled: "Connecting was cancelled.",
  expired: "That took too long. Try connecting again.",
  failed: "didn't accept the connection. Try again.",
};

export function OAuthServiceCard({
  name,
  connectHref,
  status,
  result,
  connectedNote,
  notConfigured,
  intro,
  onDisconnect,
  children,
}: {
  name: string;
  connectHref: string;
  status: OAuthServiceStatus | undefined;
  /** The `?<service>=` result the OAuth callback sent back. */
  result: string;
  /** Said after "<name> is connected." when the callback says so. */
  connectedNote: string;
  notConfigured: ReactNode;
  intro: string;
  onDisconnect: () => void;
  /** Shown while connected, above the buttons. */
  children?: ReactNode;
}) {
  const said =
    result === "connected" ? `${name} is connected. ${connectedNote}` : result === "failed" ? `${name} ${RESULTS.failed}` : RESULTS[result];
  return (
    <div className="grid gap-2 rounded-xl border border-line p-3">
      <h3 className="font-semibold">{name}</h3>
      {said && (
        <p className="rounded-xl bg-bg p-3 text-sm" role="status">
          {said}
        </p>
      )}
      {!status ? (
        <p className="text-sm text-soft">Checking…</p>
      ) : !status.configured ? (
        <p className="text-sm text-soft">{notConfigured}</p>
      ) : !status.connected ? (
        <>
          <p className="text-sm text-soft">{status.expired ? `${name} stopped accepting the connection. Connect it again.` : intro}</p>
          <a className="btn-primary justify-self-start" href={connectHref}>
            Connect {name}
          </a>
        </>
      ) : (
        <>
          {status.error && <p className="text-sm text-bad">{status.error}</p>}
          {children}
          <div className="flex flex-wrap gap-2">
            <a className="btn-ghost" href={connectHref}>
              Use Another Account
            </a>
            <ConfirmButton label="Disconnect" onConfirm={onDisconnect} />
          </div>
        </>
      )}
    </div>
  );
}
