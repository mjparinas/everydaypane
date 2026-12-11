// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import { pageView, swipeBlocked, swipePage } from "./viewPager";

describe("view paging", () => {
  it("moves to the next and previous view, and wraps", () => {
    expect(pageView(["home", "calendar", "night"], "home", 1)).toBe("calendar");
    expect(pageView(["home", "calendar", "night"], "home", -1)).toBe("night");
    expect(pageView(["home", "calendar", "night"], "night", 1)).toBe("home");
    expect(pageView(["home"], "home", 1)).toBeNull();
  });

  it("pages only on a clear sideways swipe", () => {
    expect(swipePage(-90, 10)).toBe(1);
    expect(swipePage(90, -8)).toBe(-1);
    expect(swipePage(-40, 0)).toBe(0);
    expect(swipePage(-90, 80)).toBe(0);
  });

  it("leaves swipes that start on a control alone", () => {
    const button = document.createElement("button");
    expect(swipeBlocked(button)).toBe(true);
    expect(swipeBlocked(document.createElement("div"))).toBe(false);
  });
});
