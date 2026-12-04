import { describe, expect, it } from "vitest";

import { appPathForTab, APP_TABS, tabFromHash } from "./appTabs";
import { appSignInHref, authHref } from "./site";

describe("appTabs", () => {
  it("reads known hashes and falls back to notes", () => {
    expect(tabFromHash("#shopping")).toBe("shopping");
    expect(tabFromHash("todos")).toBe("todos");
    expect(tabFromHash("#nope")).toBe("notes");
    expect(tabFromHash("")).toBe("notes");
  });

  it("builds sign-in return paths that keep the tab", () => {
    expect(appPathForTab("notes")).toBe("/app/");
    expect(appPathForTab("more")).toBe("/app/#more");
    expect(APP_TABS).toContain("chores");
  });

  it("encodes the hash in the next query so browsers do not strip it", () => {
    expect(appSignInHref("/app/#shopping")).toBe("/signin/?next=%2Fapp%2F%23shopping");
    expect(authHref("/signin/", "/app/#meals")).toBe("/signin/?next=%2Fapp%2F%23meals");
  });
});
