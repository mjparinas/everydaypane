"use client";

import { statusStore } from "./statusStore";

// Which laundry sources are connected and the machines they list (Settings › Laundry and the widget's machine picker).

export interface LaundryStatus {
  lg: boolean;
  smartthings: boolean;
  machines: { id: string; name: string; kind: "washer" | "dryer" | "combo" }[];
  error: string;
}

const store = statusStore<LaundryStatus>("/api/household/laundry/", {
  lg: false,
  smartthings: false,
  machines: [],
  error: "Couldn't ask the server",
});
export const setLaundryStatus = store.set;
export const loadLaundry = store.load;
export const useLaundry = store.use;
