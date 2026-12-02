import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workflow = readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8");
const androidReleaseWorkflow = readFileSync(new URL("../../.github/workflows/android-release.yml", import.meta.url), "utf8");
const androidAppGradle = readFileSync(new URL("../../mobile/android/app/build.gradle", import.meta.url), "utf8");

describe("CI workflow", () => {
  it("cancels stale pull request runs but never a run on main", () => {
    // Pull requests share a group per branch; pushes to main get one group per commit, so nothing cancels them.
    expect(workflow).toContain("group: ci-${{ github.event_name == 'pull_request' && github.ref || github.sha }}");
    expect(workflow).toContain("cancel-in-progress: true");
  });
});

describe("Android APK release workflow", () => {
  it("triggers on main pushes for Android-affecting paths (not iOS) and queues concurrent runs", () => {
    expect(androidReleaseWorkflow).toContain("branches: [main]");
    expect(androidReleaseWorkflow).toContain('"mobile/android/**"');
    expect(androidReleaseWorkflow).toContain('"mobile/www/**"');
    expect(androidReleaseWorkflow).toContain('"mobile/capacitor.config.json"');
    expect(androidReleaseWorkflow).toContain('"mobile/package.json"');
    expect(androidReleaseWorkflow).toContain('"mobile/package-lock.json"');
    expect(androidReleaseWorkflow).toContain("workflow_dispatch:");
    expect(androidReleaseWorkflow).not.toContain("mobile/ios");
    expect(androidReleaseWorkflow).toContain("cancel-in-progress: false");
    expect(androidReleaseWorkflow).toContain("contents: write");
  });

  it("supports signed release builds with safe cleanup and debug fallback when secrets are unset", () => {
    expect(androidReleaseWorkflow).toContain("ANDROID_KEYSTORE_BASE64");
    expect(androidReleaseWorkflow).toContain("ANDROID_KEYSTORE_PASSWORD");
    expect(androidReleaseWorkflow).toContain("ANDROID_KEY_ALIAS");
    expect(androidReleaseWorkflow).toContain("ANDROID_KEY_PASSWORD");
    expect(androidReleaseWorkflow).toContain("./gradlew assembleRelease");
    expect(androidReleaseWorkflow).toContain("./gradlew assembleDebug");
    expect(androidReleaseWorkflow).toContain('rm -f "$RUNNER_TEMP/everydaypane-release.keystore"');
    expect(androidReleaseWorkflow).toContain("gh release create");
  });

  it("wires optional release signing and CI version overrides in build.gradle", () => {
    expect(androidAppGradle).toContain("ANDROID_VERSION_CODE");
    expect(androidAppGradle).toContain("ANDROID_VERSION_NAME");
    expect(androidAppGradle).toContain("ANDROID_KEYSTORE_PATH");
    expect(androidAppGradle).toContain("signingConfigs.release");
  });
});
