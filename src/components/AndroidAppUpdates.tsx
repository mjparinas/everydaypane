"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { androidUpdateFor, type AndroidRelease } from "@/lib/androidReleases";
import { nativePlatform, nativePlugin, type NativeAppInfo } from "@/lib/nativeApp";

const CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000;
const PLAY_STORE = "https://play.google.com/store/apps/details?id=com.everydaypane.app";

export function useAndroidAppUpdates() {
  const [info, setInfo] = useState<NativeAppInfo>();
  const [releases, setReleases] = useState<AndroidRelease[]>([]);
  const [status, setStatus] = useState<"idle" | "checking" | "checked" | "error">("idle");
  const checking = useRef(false);
  const lastCheck = useRef(0);

  useEffect(() => {
    if (nativePlatform() !== "android") return;
    let active = true;
    void nativePlugin()
      ?.info()
      .then((info) => {
        if (active && info.version) setInfo(info);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const check = useCallback(async (manual = false) => {
    if (checking.current || (!manual && (document.hidden || Date.now() - lastCheck.current < CHECK_INTERVAL_MS))) return;
    checking.current = true;
    lastCheck.current = Date.now();
    setStatus("checking");
    try {
      const response = await fetch("/api/mobile/android-releases/");
      if (!response.ok) throw new Error("Release check failed");
      const data = (await response.json()) as { releases: AndroidRelease[] };
      if (!Array.isArray(data.releases)) throw new Error("Invalid release response");
      setReleases(data.releases);
      setStatus("checked");
    } catch {
      lastCheck.current = 0;
      setStatus("error");
    } finally {
      checking.current = false;
    }
  }, []);

  useEffect(() => {
    if (!info || info.installedFromPlay) return;
    const autoCheck = () => void check();
    const timer = window.setTimeout(autoCheck, 2500);
    document.addEventListener("visibilitychange", autoCheck);
    window.addEventListener("online", autoCheck);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", autoCheck);
      window.removeEventListener("online", autoCheck);
    };
  }, [check, info]);

  const release = info && !info.installedFromPlay ? androidUpdateFor(releases, info) : undefined;
  return { info, status, check, release };
}

export function AndroidAppUpdates({ updates, jumpToUpdate }: { updates: ReturnType<typeof useAndroidAppUpdates>; jumpToUpdate: boolean }) {
  const { info, check, status, release } = updates;
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    if (jumpToUpdate) {
      section.current?.focus({ preventScroll: true });
      section.current?.scrollIntoView();
    }
  }, [info, jumpToUpdate]);
  if (!info) return null;

  const available = release?.update;
  const notes = available ?? release?.current;
  return (
    <section ref={section} tabIndex={-1} className="grid scroll-mt-24 gap-2 border-t border-line pt-3" aria-label="Android app updates">
      <div>
        <h3 className="font-semibold">App Version</h3>
        <p className="text-sm text-soft">{info.version}</p>
      </div>
      {info.installedFromPlay ? (
        <>
          <a className="btn-ghost justify-self-start" href={PLAY_STORE}>
            Check for Updates
          </a>
          <a className="justify-self-start text-sm text-brand underline" href={PLAY_STORE}>
            What’s New on Google Play
          </a>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-ghost" disabled={status === "checking"} onClick={() => void check(true)}>
              {status === "checking" ? "Checking…" : "Check for Updates"}
            </button>
            {available && (
              <a className="btn-primary" href={available.downloadUrl}>
                Download Update
              </a>
            )}
          </div>
          <p className="text-sm text-soft" role="status">
            {status === "error"
              ? "Couldn’t check for updates. Try again."
              : available
                ? `Android ${available.version} is available.`
                : status === "checked"
                  ? release?.canCompare
                    ? "Your app is up to date."
                    : "Couldn’t compare this build with GitHub releases."
                  : ""}
          </p>
          {available && release?.reinstall && (
            <p className="text-sm text-soft">
              This update requires a fresh install. Download the APK, then uninstall Everydaypane before opening it. You’ll need to sign in
              and set up this phone again.
            </p>
          )}
          <details key={notes?.version} className="text-sm">
            <summary className="cursor-pointer font-semibold">What’s New{available ? ` in ${available.version}` : ""}</summary>
            {notes?.notes.length ? (
              <ul className="list-disc space-y-1 ps-5 pt-2 text-soft">
                {notes.notes.map((note, i) => (
                  <li key={i}>{note}</li>
                ))}
              </ul>
            ) : (
              <p className="pt-2 text-soft">Release notes are unavailable for this build.</p>
            )}
          </details>
        </>
      )}
    </section>
  );
}
