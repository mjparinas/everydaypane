"use client";

import { statusStore } from "./statusStore";

// Whether a Blue Riiot sign-in is saved, and its pools (Settings › Pool and the widget's pool picker).

export interface PoolStatus {
  configured: boolean;
  pools: { id: string; name: string }[];
  error: string;
}

const store = statusStore<PoolStatus>("/api/household/blueriiot/", { configured: false, pools: [], error: "Couldn't ask the server" });
export const setPoolStatus = store.set;
export const loadPools = store.load;
export const usePools = store.use;
