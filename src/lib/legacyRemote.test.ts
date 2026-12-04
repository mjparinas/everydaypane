import { describe, expect, it } from "vitest";

import { legacyRemoteTarget } from "./legacyRemote";

describe("legacyRemoteTarget", () => {
  it("sends the old remote's home to the app home", () => {
    expect(legacyRemoteTarget([])).toBe("/app/");
    expect(legacyRemoteTarget(["messages"])).toBe("/app/");
  });

  it("opens the matching app tab", () => {
    expect(legacyRemoteTarget(["shopping"])).toBe("/app/#shopping");
    expect(legacyRemoteTarget(["Meals"])).toBe("/app/#meals");
    expect(legacyRemoteTarget(["tasks"])).toBe("/app/#todos");
    expect(legacyRemoteTarget(["timers"])).toBe("/app/#more");
  });

  it("keeps a wall unlock code", () => {
    expect(legacyRemoteTarget(["unlock"], "AB12 CD34")).toBe("/signin/phone/?code=AB12%20CD34");
    expect(legacyRemoteTarget(["unlock"])).toBe("/signin/phone/");
  });

  it("falls back to the app home for anything else", () => {
    expect(legacyRemoteTarget(["nope", "deeper"])).toBe("/app/");
    expect(legacyRemoteTarget(["constructor"])).toBe("/app/");
  });
});
