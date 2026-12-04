"use client";

import { useEffect } from "react";

import { capPlatform, isCapacitor } from "@/lib/capacitor";

type CapPlugin = {
  requestPermissions?: () => Promise<{ receive?: string }>;
  register?: () => Promise<void>;
  addListener?: (event: string, cb: (data: { value?: string }) => void) => Promise<unknown> | void;
};

function plugin(name: string): CapPlugin | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & { Capacitor?: { Plugins?: Record<string, CapPlugin> } };
  return w.Capacitor?.Plugins?.[name] ?? null;
}

/**
 * Capacitor native bridge: push registration.
 * Talks to Cap plugins injected by the native shell — no npm Cap imports in Next (those live in apps/mobile).
 */
export function CapBridge({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    if (!isCapacitor()) return;

    async function setupPush() {
      const PushNotifications = plugin("PushNotifications");
      if (!PushNotifications?.requestPermissions || !PushNotifications.register) return;
      try {
        const perm = await PushNotifications.requestPermissions();
        if (perm.receive !== "granted") return;
        await PushNotifications.register();
        void PushNotifications.addListener?.("registration", (token) => {
          if (!token.value) return;
          void fetch("/api/family/push/", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              op: "register",
              token: token.value,
              platform: capPlatform() === "web" ? "web" : capPlatform(),
              categories: ["timers", "shopping", "messages", "chores", "alerts"],
            }),
          });
        });
      } catch {
        /* preview without plugins */
      }
    }

    void setupPush();
  }, []);

  return <>{children}</>;
}
