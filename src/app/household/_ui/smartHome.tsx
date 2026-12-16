"use client";

import type { DirectSmartProvider } from "@/lib/smartHome";

import { statusStore } from "./statusStore";

export interface SmartServiceStatus {
  configured: boolean;
  connected: boolean;
  expired?: boolean;
  error?: string;
}

export type SmartHomeStatus = Record<DirectSmartProvider, SmartServiceStatus>;

export interface SmartProviderDetail extends SmartServiceStatus {
  devices: { id: string; name: string; sku?: string }[];
}

const failed: SmartHomeStatus = {
  nest: { configured: false, connected: false, error: "Couldn't ask the server" },
  ecobee: { configured: false, connected: false, error: "Couldn't ask the server" },
  smartthings: { configured: false, connected: false, error: "Couldn't ask the server" },
  govee: { configured: false, connected: false, error: "Couldn't ask the server" },
  hue: { configured: false, connected: false, error: "Couldn't ask the server" },
  lifx: { configured: false, connected: false, error: "Couldn't ask the server" },
};

const store = statusStore<SmartHomeStatus>("/api/household/smart-home/", failed);
export const loadSmartHome = store.load;
export const useSmartHome = store.use;

export async function loadSmartProvider(provider: DirectSmartProvider): Promise<SmartProviderDetail> {
  const r = await fetch(`/api/household/smart-home/?provider=${provider}`);
  if (!r.ok) return { configured: false, connected: false, devices: [], error: "Couldn't load devices" };
  return r.json() as Promise<SmartProviderDetail>;
}
