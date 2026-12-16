"use client";

import { createElement } from "react";

import { statusStore } from "./statusStore";

// Home Assistant's status and entity list, loaded once per page and shared by the Settings panel and the widget
// pickers (listing every entity can take a few seconds through the tunnel).

export interface HaStatus {
  tokenSet: boolean;
  accessSet: boolean;
  connected: boolean;
  message?: string;
  error?: string;
  entities: { id: string; name: string }[];
}

const store = statusStore<HaStatus>("/api/household/ha/", {
  tokenSet: false,
  accessSet: false,
  connected: false,
  error: "Couldn't ask the server",
  entities: [],
});
export const loadHa = store.load;
export const useHa = store.use;

/** Suggestions for an entity field: every entity, or those starting with `only` (such as "camera."). */
export function HaEntityList({ id, only }: { id: string; only?: string }) {
  const status = useHa();
  const entities = (status?.entities ?? []).filter((e) => !only || e.id.startsWith(only));
  return createElement(
    "datalist",
    { id },
    entities.map((e) => createElement("option", { key: e.id, value: e.id }, e.name === e.id ? undefined : e.name)),
  );
}
