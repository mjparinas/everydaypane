"use client";

import { CalendarAccountPanel } from "./CalendarAccountPanel";

// Google Calendar (Melvin, 2026-11-17): connect an account once, then pick which of its calendars the schedule and
// month widgets show, and in what colour. The token stays on the server; this panel only learns whether it's set.

const RESULTS: Record<string, string> = {
  connected: "Google Calendar is connected. Pick the calendars to show below, then Publish to Wall.",
  cancelled: "Connecting Google Calendar was cancelled.",
  expired: "That took too long. Try connecting again.",
  failed: "Google didn't accept the connection. Try again.",
};

export function GooglePanel() {
  return (
    <CalendarAccountPanel
      provider="google"
      title="Google Calendar"
      results={RESULTS}
      notConfigured={
        <>Google sign-in isn&rsquo;t set up on the server yet (GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET as Worker secrets).</>
      }
      connectHint={(expired) =>
        expired
          ? "Google stopped accepting the connection (it was revoked or the password changed). Connect it again."
          : "Connect a Google account to show its calendars on the schedule and month widgets. Everydaypane can only read them."
      }
    />
  );
}
