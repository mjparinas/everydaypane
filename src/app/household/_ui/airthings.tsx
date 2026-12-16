"use client";

import { statusStore } from "./statusStore";

// Whether an Airthings API client is saved, and its devices (Settings › Indoor air and the widget's device picker).

export interface AirthingsStatus {
  configured: boolean;
  devices: { serial: string; name: string; type: string }[];
  error: string;
}

const store = statusStore<AirthingsStatus>("/api/household/airthings/", {
  configured: false,
  devices: [],
  error: "Couldn't ask the server",
});
export const setAirthingsStatus = store.set;
export const loadAirthings = store.load;
export const useAirthings = store.use;
