import { describe, expect, it } from "vitest";

import { androidUpdateFor, parseAndroidReleases } from "./androidReleases";

function githubRelease(run: number, debug = false) {
  const tag = `android-v1.0.0-b${run}`;
  return {
    draft: false,
    prerelease: false,
    tag_name: tag,
    body: "## Everydaypane Android\n\n### Android changes\n\n- Improve push registration (7e8640c)\n\n**Full diff:** https://github.com",
    assets: [
      {
        state: "uploaded",
        browser_download_url: `https://github.com/mjparinas/everydaypane/releases/download/${tag}/everydaypane-${tag}${debug ? "-debug" : ""}.apk`,
      },
    ],
  };
}

describe("Android APK updates", () => {
  it("parses workflow versions and notes and excludes prereleases and foreign download links", () => {
    const invalid = { ...githubRelease(6), assets: [{ state: "uploaded", browser_download_url: "https://example.com/update.apk" }] };
    const releases = parseAndroidReleases([invalid, githubRelease(9), { ...githubRelease(12), prerelease: true }, githubRelease(10)]);
    expect(releases.map(({ versionCode }) => versionCode)).toEqual([11, 10]);
    expect(releases[0]?.notes).toEqual(["Improve push registration"]);
  });

  it("protects signed installations from debug builds and supports older debug builds without versionCode", () => {
    const releases = parseAndroidReleases([githubRelease(3, true), githubRelease(4), githubRelease(5, true)]);
    expect(androidUpdateFor(releases, { version: "1.0.0+3" })).toMatchObject({
      current: { version: "1.0.0+3" },
      update: { version: "1.0.0+5" },
      reinstall: true,
    });
    expect(androidUpdateFor(releases, { version: "1.0.0+4", versionCode: 5, debug: false }).update).toBeUndefined();
    expect(androidUpdateFor(releases, { version: "1.0.0+3", versionCode: 4, debug: false })).toMatchObject({
      update: { version: "1.0.0+4" },
      reinstall: false,
    });
  });
});
