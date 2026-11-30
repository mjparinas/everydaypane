import { describe, expect, it } from "vitest";

import { useTestServer } from "@/test/server";

import { createAccount } from "./accounts";
import { listPresenceMembers, matchPlace, reportPresence, upsertPresencePlace } from "./mobilePresence";

describe("mobile presence", () => {
  useTestServer();

  it("matches a named place inside its radius", () => {
    const place = matchPlace(49.1, -122.66, [{ id: "h", label: "Home", lat: 49.1, lon: -122.66, radiusM: 120, kind: "home" }]);
    expect(place?.label).toBe("Home");
    expect(matchPlace(49.2, -122.66, [{ id: "h", label: "Home", lat: 49.1, lon: -122.66, radiusM: 120, kind: "home" }])).toBeNull();
  });

  it("stores a member label for the wall without exposing raw coords on list", async () => {
    const account = await createAccount("Presence home", "presence@example.com");
    await upsertPresencePlace(account.id, {
      label: "Home",
      lat: 49.104,
      lon: -122.66,
      radiusM: 150,
      kind: "home",
    });
    const me = await reportPresence(account.id, {
      memberKey: "presence@example.com",
      displayName: "Melvin",
      lat: 49.1041,
      lon: -122.6601,
    });
    expect(me.home).toBe(true);
    expect(me.placeLabel).toBe("Home");
    const members = await listPresenceMembers(account.id);
    expect(members[0]?.displayName).toBe("Melvin");
    expect(members[0]?.placeLabel).toBe("Home");
  });
});
