"use client";

import { CalendarAccountPanel } from "./CalendarAccountPanel";

const RESULTS: Record<string, string> = {
  connected: "Microsoft 365 is connected. Pick the calendars to show below, then Publish to Wall.",
  cancelled: "Connecting Microsoft 365 was cancelled.",
  expired: "That took too long. Try connecting again.",
  failed: "Microsoft didn't accept the connection. Try again.",
};

export function MicrosoftPanel() {
  return (
    <CalendarAccountPanel
      provider="microsoft"
      title="Microsoft 365"
      results={RESULTS}
      notConfigured={
        <>Microsoft sign-in isn&rsquo;t set up on the server yet (MICROSOFT_CLIENT_ID and MICROSOFT_CLIENT_SECRET as Worker secrets).</>
      }
      connectHint={(expired) =>
        expired
          ? "Microsoft stopped accepting the connection. Connect it again."
          : "Connect a Microsoft account to show its calendars beside Google and calendar links. Everydaypane can only read them."
      }
    />
  );
}
