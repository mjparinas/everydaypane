import { describe, expect, it } from "vitest";

import { storedVideoType } from "./library";

describe("library videos", () => {
  it("recognises MP4, MOV and WebM by their first bytes", () => {
    const mp4 = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
    const mov = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x71, 0x74, 0x20, 0x20]);
    const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]);
    expect(storedVideoType(mp4)).toBe("video/mp4");
    expect(storedVideoType(mov)).toBe("video/quicktime");
    expect(storedVideoType(webm)).toBe("video/webm");
    expect(storedVideoType(new Uint8Array([0xff, 0xd8, 0xff]))).toBeNull();
  });
});
