export interface AndroidRelease {
  version: string;
  versionCode: number;
  downloadUrl: string;
  notes: string[];
  debug: boolean;
}

const RELEASE_DOWNLOADS = "https://github.com/mjparinas/everydaypane/releases/download";

export function parseAndroidReleases(data: unknown): AndroidRelease[] {
  if (!Array.isArray(data)) throw new Error("Invalid GitHub releases response");
  const releases: AndroidRelease[] = [];

  for (const release of data) {
    if (release?.draft !== false || release.prerelease !== false) continue;
    const tag: unknown = release.tag_name;
    const body: unknown = release.body;
    if (typeof tag !== "string" || typeof body !== "string" || !Array.isArray(release.assets)) continue;
    const match = /^android-v(\d+\.\d+\.\d+)-b(\d+)(?:-r\d+-[\da-f]+)?$/.exec(tag);
    if (!match) continue;
    const version = `${match[1]}+${match[2]}`;
    const versionCode = Number(match[2]) + 1;
    if (!Number.isSafeInteger(versionCode)) continue;

    const signedUrl = `${RELEASE_DOWNLOADS}/${tag}/everydaypane-${tag}.apk`;
    const debugUrl = `${RELEASE_DOWNLOADS}/${tag}/everydaypane-${tag}-debug.apk`;
    const asset = release.assets.find(
      (asset: { browser_download_url?: unknown; state?: unknown } | null) =>
        asset?.state === "uploaded" && asset.browser_download_url === signedUrl,
    );
    if (
      !asset &&
      !release.assets.some(
        (asset: { browser_download_url?: unknown; state?: unknown } | null) =>
          asset?.state === "uploaded" && asset.browser_download_url === debugUrl,
      )
    )
      continue;

    const notesBlock = body.split(/^### Android changes\s*$/m)[1]?.split(/^\*\*Full diff:\*\*/m)[0] ?? "";
    const notes = notesBlock
      .split("\n")
      .filter((line) => line.startsWith("- "))
      .slice(0, 12)
      .map((line) =>
        line
          .slice(2)
          .replace(/\s+\([\da-f]{7,40}\)$/, "")
          .replaceAll("`", "")
          .trim(),
      );
    releases.push({ version, versionCode, downloadUrl: asset ? signedUrl : debugUrl, notes, debug: !asset });
  }

  return releases.sort((a, b) => b.versionCode - a.versionCode);
}

export function androidUpdateFor(releases: AndroidRelease[], installed: { version: string; versionCode?: number; debug?: boolean }) {
  const current = releases.find(
    (release) =>
      release.version === installed.version && (installed.versionCode === undefined || release.versionCode === installed.versionCode),
  );
  // Older GitHub builds expose only versionName. It includes the workflow's run number.
  const run = /^\d+\.\d+\.\d+\+(\d+)$/.exec(installed.version)?.[1];
  const versionCode = installed.versionCode ?? (run === undefined ? null : Number(run) + 1);
  const debug = installed.debug ?? current?.debug;
  const update =
    versionCode === null ? undefined : releases.find((release) => release.versionCode > versionCode && (!release.debug || debug === true));
  return { current, update, canCompare: versionCode !== null, reinstall: Boolean(update && (update.debug || debug === true)) };
}
