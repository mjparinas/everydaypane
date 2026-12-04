import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = new URL("../..", import.meta.url).pathname;
const mobilePackage = JSON.parse(readFileSync(join(root, "mobile/package.json"), "utf8")) as { dependencies?: Record<string, string> };

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("native plugins the app's pages use", () => {
  it("offers no biometric lock unless mobile/ installs a biometric plugin", () => {
    // The "Require Face ID / fingerprint" switch saved a setting and called a NativeBiometric plugin the shell never
    // had, so nothing ever locked (removed 2026-12-03).
    const installed = Object.keys(mobilePackage.dependencies ?? {}).some((name) => /biometric/i.test(name));
    if (installed) return;
    const offenders = sources(join(root, "src")).filter((path) => /biometric|face id/i.test(readFileSync(path, "utf8")));
    expect(offenders.map((path) => path.slice(root.length))).toEqual([]);
  });
});
