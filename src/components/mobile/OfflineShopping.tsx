"use client";

import { useSyncExternalStore } from "react";

import { isCapacitor } from "@/lib/capacitor";

function subscribeOnline(onStore: () => void) {
  window.addEventListener("online", onStore);
  window.addEventListener("offline", onStore);
  return () => {
    window.removeEventListener("online", onStore);
    window.removeEventListener("offline", onStore);
  };
}

function onlineSnapshot() {
  return navigator.onLine;
}

function serverOnlineSnapshot() {
  return true;
}

let shopCacheInstalled = false;

function installShoppingCache() {
  if (typeof window === "undefined" || shopCacheInstalled) return;
  shopCacheInstalled = true;
  const orig = window.fetch.bind(window);
  window.fetch = async (...args) => {
    const r = await orig(...args);
    try {
      const url = typeof args[0] === "string" ? args[0] : args[0] instanceof Request ? args[0].url : "";
      if (url.includes("/api/shopping/") && r.ok) {
        const clone = r.clone();
        const body = await clone.text();
        localStorage.setItem("everydaypane.m.shopping", body);
        if (isCapacitor()) {
          const Preferences = (
            window as Window & { Capacitor?: { Plugins?: { Preferences?: { set: (o: { key: string; value: string }) => Promise<void> } } } }
          ).Capacitor?.Plugins?.Preferences;
          await Preferences?.set?.({ key: "everydaypane.m.shopping", value: body });
        }
      }
    } catch {
      /* ignore cache failures */
    }
    return r;
  };
}

/** Caches the last shopping GET in Preferences / localStorage for offline read on the companion. */
export function OfflineShoppingHint() {
  installShoppingCache();
  const online = useSyncExternalStore(subscribeOnline, onlineSnapshot, serverOnlineSnapshot);

  if (online) return null;
  let hasCache = false;
  try {
    hasCache = Boolean(localStorage.getItem("everydaypane.m.shopping"));
  } catch {
    hasCache = false;
  }
  return (
    <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
      {hasCache ? "You're offline — showing the last list kept on this phone." : "You're offline — changes will sync when you're back."}
    </p>
  );
}
