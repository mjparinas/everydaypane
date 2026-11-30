"use client";

import { useEffect, useState } from "react";

import { capPlatform, isCapacitor } from "@/lib/capacitor";

type CapPlugin = {
  requestPermissions?: () => Promise<{ receive?: string }>;
  register?: () => Promise<void>;
  addListener?: (event: string, cb: (data: { value?: string }) => void) => Promise<unknown> | void;
  isAvailable?: () => Promise<{ isAvailable?: boolean }>;
  verifyIdentity?: (opts: { reason: string; title: string; subtitle: string }) => Promise<void>;
};

function plugin(name: string): CapPlugin | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & { Capacitor?: { Plugins?: Record<string, CapPlugin> } };
  return w.Capacitor?.Plugins?.[name] ?? null;
}

/**
 * Capacitor native bridge: push registration and optional biometric gate.
 * Talks to Cap plugins injected by the native shell — no npm Cap imports in Next (those live in apps/mobile).
 */
export function CapBridge({ children }: { children: React.ReactNode }) {
  const [unlocked, setUnlocked] = useState(true);
  const [bioError, setBioError] = useState("");

  useEffect(() => {
    if (!isCapacitor()) return;
    let cancelled = false;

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

    async function setupBio() {
      try {
        if (localStorage.getItem("everydaypane.m.biometric") !== "1") return;
        const NativeBiometric = plugin("NativeBiometric");
        if (!NativeBiometric?.isAvailable || !NativeBiometric.verifyIdentity) return;
        const available = await NativeBiometric.isAvailable();
        if (!available.isAvailable) return;
        if (cancelled) return;
        setUnlocked(false);
        await NativeBiometric.verifyIdentity({
          reason: "Unlock Everydaypane",
          title: "Everydaypane",
          subtitle: "Confirm it's you",
        });
        if (!cancelled) setUnlocked(true);
      } catch {
        if (!cancelled) {
          setBioError("Couldn't unlock with biometrics. Continue without lock, or try again.");
          setUnlocked(false);
        }
      }
    }

    void setupPush();
    void setupBio();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!unlocked) {
    return (
      <div className="mx-auto grid max-w-md gap-3 p-6 text-center">
        <p className="text-lg font-semibold">Unlock Everydaypane</p>
        {bioError ? (
          <p className="text-sm text-red-600">{bioError}</p>
        ) : (
          <p className="text-sm text-zinc-600">Confirm with Face ID or your fingerprint.</p>
        )}
        <button
          type="button"
          className="btn"
          onClick={() => {
            setBioError("");
            setUnlocked(true);
            try {
              localStorage.setItem("everydaypane.m.biometric", "0");
            } catch {
              /* ignore */
            }
          }}
        >
          Continue without lock
        </button>
      </div>
    );
  }

  return <>{children}</>;
}
