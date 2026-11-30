/** True when the page is running inside the Everydaypane Capacitor shell. */
export function isCapacitor(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as Window & { Capacitor?: { isNativePlatform?: () => boolean } };
  return Boolean(w.Capacitor?.isNativePlatform?.());
}

export type CapPlatform = "ios" | "android" | "web";

export function capPlatform(): CapPlatform {
  if (typeof window === "undefined") return "web";
  const w = window as Window & { Capacitor?: { getPlatform?: () => string } };
  const p = w.Capacitor?.getPlatform?.();
  if (p === "ios" || p === "android") return p;
  return "web";
}
