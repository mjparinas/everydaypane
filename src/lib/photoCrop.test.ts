import { describe, expect, it } from "vitest";

import { clampCrop, cropForAspect, resizeCrop } from "./photoCrop";

describe("photo crop", () => {
  it("keeps a crop inside the picture", () => {
    expect(clampCrop({ x: -10, y: -4, w: 40, h: 30 }, 100, 80)).toEqual({ x: 0, y: 0, w: 40, h: 30 });
    expect(clampCrop({ x: 90, y: 70, w: 40, h: 30 }, 100, 80)).toEqual({ x: 60, y: 50, w: 40, h: 30 });
  });

  it("centres a square crop", () => {
    expect(cropForAspect(200, 100, 1)).toEqual({ x: 50, y: 0, w: 100, h: 100 });
    expect(cropForAspect(200, 100, null)).toEqual({ x: 0, y: 0, w: 200, h: 100 });
  });

  it("resizes from a corner and keeps a locked aspect", () => {
    const next = resizeCrop({ x: 10, y: 10, w: 40, h: 40 }, "se", 20, 0, 200, 200, 1);
    expect(next.w).toBeCloseTo(next.h);
    expect(next.x).toBe(10);
    expect(next.y).toBe(10);
  });

  it("keeps a locked aspect when the crop hits an edge", () => {
    const next = resizeCrop({ x: 150, y: 10, w: 40, h: 40 }, "se", 80, 0, 200, 200, 1);
    expect(next.w).toBeCloseTo(next.h);
    expect(next.x + next.w).toBeLessThanOrEqual(200);
    expect(next.y + next.h).toBeLessThanOrEqual(200);
  });
});
