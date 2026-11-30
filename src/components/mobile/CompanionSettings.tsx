"use client";

import { useSyncExternalStore } from "react";

function readBio(): boolean {
  try {
    return localStorage.getItem("everydaypane.m.biometric") === "1";
  } catch {
    return false;
  }
}

const bioListeners = new Set<() => void>();
function subscribeBio(onStore: () => void) {
  bioListeners.add(onStore);
  return () => {
    bioListeners.delete(onStore);
  };
}
function getBioSnapshot() {
  return readBio();
}
function getServerBioSnapshot() {
  return false;
}

export function CompanionSettings() {
  const bio = useSyncExternalStore(subscribeBio, getBioSnapshot, getServerBioSnapshot);

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="text-sm font-bold">App settings</h2>
      <label className="mt-3 flex items-center justify-between gap-3 text-sm">
        <span>Require Face ID / fingerprint when opening</span>
        <input
          type="checkbox"
          checked={bio}
          onChange={(e) => {
            const on = e.target.checked;
            try {
              localStorage.setItem("everydaypane.m.biometric", on ? "1" : "0");
            } catch {
              /* ignore */
            }
            for (const l of bioListeners) l();
          }}
        />
      </label>
      <p className="mt-2 text-xs text-zinc-500">Push alerts for timers and family updates use the categories registered on this device.</p>
    </section>
  );
}
