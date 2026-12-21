import { describe, expect, it } from "vitest";

import { freeDefaultConfig } from "@/lib/config/defaults";

import { localise, placeFromHeaders, untouchedStarter } from "./firstLocation";

const toronto = new Headers({
  "cf-ipcity": "Toronto",
  "cf-ipcountry": "CA",
  "cf-region-code": "ON",
  "cf-iplatitude": "43.6532",
  "cf-iplongitude": "-79.3832",
  "cf-timezone": "America/Toronto",
});

describe("first visit location", () => {
  it("reads the visitor's city from Cloudflare's headers", () => {
    expect(placeFromHeaders(toronto)).toEqual({
      name: "Toronto, ON",
      latitude: 43.6532,
      longitude: -79.3832,
      timeZone: "America/Toronto",
      country: "CA",
    });
    expect(placeFromHeaders(new Headers())).toBeNull();
    expect(
      placeFromHeaders(
        new Headers({
          "cf-ipcity": "S%C3%A3o%20Paulo",
          "cf-iplatitude": "-23.5",
          "cf-iplongitude": "-46.6",
          "cf-timezone": "America/Sao_Paulo",
          "cf-ipcountry": "BR",
        }),
      )?.name,
    ).toBe("São Paulo, BR");
  });

  it("moves the starter's weather, clock and date, and only an unsaved starter", () => {
    const starter = freeDefaultConfig();
    expect(untouchedStarter(starter, 0)).toBe(true);
    expect(untouchedStarter(starter, 1)).toBe(false);
    const next = localise(starter, placeFromHeaders(toronto)!)!;
    expect(next.location).toMatchObject({ name: "Toronto, ON", timeZone: "America/Toronto" });
    expect(next.units).toBe("metric");
    const clock = next.views[0]!.widgets.find((w) => w.type === "clock");
    expect(clock).toMatchObject({ timeZone: "America/Toronto", label: "Toronto" });
    expect(untouchedStarter(next, 0)).toBe(false);
  });

  it("switches U.S. households to Fahrenheit", () => {
    const seattle = new Headers({
      "cf-ipcity": "Seattle",
      "cf-ipcountry": "US",
      "cf-region-code": "WA",
      "cf-iplatitude": "47.6",
      "cf-iplongitude": "-122.3",
      "cf-timezone": "America/Los_Angeles",
    });
    expect(localise(freeDefaultConfig(), placeFromHeaders(seattle)!)!.units).toBe("imperial");
  });
});
