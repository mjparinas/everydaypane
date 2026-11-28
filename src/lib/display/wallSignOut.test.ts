// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

import { notifyWallSignOut, onWallSignOut } from "./wallSignOut";

describe("wall sign-out across tabs", () => {
  it("notifies an open wall only for a sign-out event and stops listening on cleanup", () => {
    const lock = vi.fn();
    const stop = onWallSignOut(lock);
    const set = vi.spyOn(Storage.prototype, "setItem");
    notifyWallSignOut();
    const [key, value] = set.mock.calls[0]!;
    window.dispatchEvent(new StorageEvent("storage", { key: "another-setting", newValue: value }));
    window.dispatchEvent(new StorageEvent("storage", { key, newValue: null }));
    expect(lock).not.toHaveBeenCalled();
    window.dispatchEvent(new StorageEvent("storage", { key, newValue: value }));
    expect(lock).toHaveBeenCalledOnce();
    stop();
    window.dispatchEvent(new StorageEvent("storage", { key, newValue: value }));
    expect(lock).toHaveBeenCalledOnce();
    set.mockRestore();
  });
});
