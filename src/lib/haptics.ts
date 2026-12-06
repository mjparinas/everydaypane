import { hapticsPlugin } from "@/lib/nativeApp";

// A small tap under the thumb when something lands (Melvin, 2026-12-05: "Haptics in the app"). Only inside the
// Everydaypane app, where @capacitor/haptics is built in; in a browser, or an app build from before the plugin was
// added, this does nothing. Kept for things a person did that reached the wall (a tick, a note), never navigation.

export type Haptic = "light" | "success";

export function haptic(kind: Haptic): void {
  const plugin = hapticsPlugin();
  if (!plugin) return;
  // An older app build rejects the call ("not implemented"); a tap that didn't happen is never worth an error.
  const done = kind === "success" ? plugin.notification({ type: "SUCCESS" }) : plugin.impact({ style: "LIGHT" });
  void Promise.resolve(done).catch(() => undefined);
}
