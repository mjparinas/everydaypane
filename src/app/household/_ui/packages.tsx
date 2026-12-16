"use client";

import { Section } from "./fields";
import { KeyConnectForm } from "./KeyConnectForm";
import { statusStore } from "./statusStore";

// Package tracking: whether a 17TRACK API key is saved and how much tracking quota is left (Settings › Packages and the
// Packages widget's settings).

export interface PackagesStatus {
  configured: boolean;
  remaining?: number;
  total?: number;
  error: string;
}

const store = statusStore<PackagesStatus>("/api/household/packages/", { configured: false, error: "Couldn't ask the server" });
const setStatus = store.set;
export const usePackages = store.use;

/** Settings › Packages: the household's 17TRACK API key, checked with 17TRACK before it is saved. */
export function PackagesSection() {
  const status = usePackages();
  return (
    <Section id="settings-packages" title="Packages (17TRACK)">
      <p className="text-sm text-soft">
        Live status and expected delivery day for the tracking numbers on your Packages widgets, from Canada Post, Purolator, UPS, FedEx,
        DHL, USPS and most other carriers. Make a free account at 17track.net, open the API dashboard (api.17track.net), copy the key under
        Settings › Security and paste it here; it is checked with 17TRACK and saved encrypted. Each new tracking number uses one of the
        key&apos;s quota. See docs/packages.md.
      </p>
      <KeyConnectForm
        url="/api/household/packages/"
        service="17TRACK"
        status={status}
        connectedNote={
          status?.remaining !== undefined
            ? `${status.remaining.toLocaleString("en-CA")}${status.total !== undefined ? ` of ${status.total.toLocaleString("en-CA")}` : ""} tracking numbers left on this key.`
            : ""
        }
        fields={[{ name: "apiKey", label: "API Key", maxLength: 100, password: true }]}
        replaceLabel="Replace API Key"
        onSaved={(body) =>
          setStatus({
            configured: Boolean(body.configured),
            remaining: body.remaining as number | undefined,
            total: body.total as number | undefined,
            error: "",
          })
        }
      />
    </Section>
  );
}
