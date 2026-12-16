"use client";

import { Section } from "./fields";
import { KeyConnectForm } from "./KeyConnectForm";
import { statusStore } from "./statusStore";

// Rachio sprinklers: whether an API key is saved and its controllers (Settings › Sprinklers and the widget's picker).

export interface RachioStatus {
  configured: boolean;
  controllers: { id: string; name: string }[];
  error: string;
}

const store = statusStore<RachioStatus>("/api/household/rachio/", { configured: false, controllers: [], error: "Couldn't ask the server" });
const setRachioStatus = store.set;
export const useRachio = store.use;

/** Settings › Sprinklers: the household's Rachio API key, checked with Rachio before it is saved. */
export function SprinklersSection() {
  const status = useRachio();
  return (
    <Section id="settings-sprinklers" title="Sprinklers (Rachio)">
      <p className="text-sm text-soft">
        The next watering from your Rachio controllers, with a Skip button on the wall. Copy your API key from the Rachio app (Profile › API
        key) or app.rach.io (Account settings › Get API key) and paste it here; it is checked with Rachio and saved encrypted. See
        docs/rachio.md.
      </p>
      <KeyConnectForm
        url="/api/household/rachio/"
        service="Rachio"
        status={status}
        connectedNote={
          status?.controllers.length
            ? `Controllers: ${status.controllers.map((c) => c.name).join(", ")}.`
            : "Rachio lists no controllers for this key yet."
        }
        fields={[{ name: "apiKey", label: "API Key", maxLength: 100, password: true }]}
        replaceLabel="Replace API Key"
        onSaved={(body) =>
          setRachioStatus({
            configured: Boolean(body.configured),
            controllers: (body.controllers as RachioStatus["controllers"]) ?? [],
            error: "",
          })
        }
      />
    </Section>
  );
}
