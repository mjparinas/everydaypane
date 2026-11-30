import type { CapacitorConfig } from "@capacitor/cli";

// Everydaypane companion (Melvin, 2026-11-29): wall is the OS; this shell loads the /m/ remote UI.
// Dev: point at local Next. Production builds set CAP_SERVER_URL to https://www.everydaypane.com.

const serverUrl = process.env.CAP_SERVER_URL?.trim() || "http://localhost:3000";

const config: CapacitorConfig = {
  appId: "com.everydaypane.app",
  appName: "Everydaypane",
  webDir: "www",
  server: {
    url: `${serverUrl.replace(/\/$/, "")}/m/`,
    cleartext: serverUrl.startsWith("http://"),
  },
  plugins: {
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"],
    },
    LocalNotifications: {
      smallIcon: "ic_stat_icon_config_sample",
      iconColor: "#3b5bdb",
    },
  },
};

export default config;
