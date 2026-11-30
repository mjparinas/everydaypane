"use client";

import { useEffect, useState } from "react";

import { isCapacitor } from "@/lib/capacitor";

type Place = { id: string; label: string; lat: number; lon: number; radiusM: number; kind: string };
type Member = { memberKey: string; displayName: string; placeLabel: string; home: boolean; updatedAt: number };
type Me = { placeLabel: string; home: boolean } | null;

export function PresenceRemote({ isAdmin }: { isAdmin: boolean }) {
  const [sharing, setSharing] = useState(false);
  const [me, setMe] = useState<Me>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [places, setPlaces] = useState<Place[]>([]);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    void fetch("/api/family/presence/")
      .then(async (r) => {
        if (!r.ok) throw new Error("load");
        return (await r.json()) as { sharing: boolean; me: Me; members: Member[]; places: Place[] };
      })
      .then((body) => {
        if (!live) return;
        setSharing(body.sharing);
        setMe(body.me);
        setMembers(body.members);
        setPlaces(body.places);
        setError("");
      })
      .catch(() => {
        if (live) setError("Couldn't load presence.");
      });
    return () => {
      live = false;
    };
  }, [tick]);

  useEffect(() => {
    if (!sharing) return;
    let cancelled = false;
    let watchId: number | null = null;

    async function report(lat: number, lon: number, accuracyM?: number) {
      await fetch("/api/family/presence/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          op: "report",
          lat,
          lon,
          accuracyM: accuracyM ?? null,
          displayName: name.trim() || undefined,
        }),
      });
      if (!cancelled) setTick((n) => n + 1);
    }

    async function start() {
      try {
        if (isCapacitor()) {
          const Geo = (
            window as Window & {
              Capacitor?: {
                Plugins?: {
                  Geolocation?: {
                    watchPosition: (
                      opts: object,
                      cb: (pos: { coords: { latitude: number; longitude: number; accuracy: number } }, err?: unknown) => void,
                    ) => Promise<string>;
                  };
                };
              };
            }
          ).Capacitor?.Plugins?.Geolocation;
          if (Geo?.watchPosition) {
            await Geo.watchPosition({ enableHighAccuracy: true, timeout: 20_000 }, (pos, err) => {
              if (err || !pos) return;
              void report(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
            });
            return;
          }
        }
        if (!navigator.geolocation) {
          setError("Location isn't available on this device.");
          return;
        }
        watchId = navigator.geolocation.watchPosition(
          (pos) => void report(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy),
          () => setError("Couldn't get a location fix. Check permissions."),
          { enableHighAccuracy: true, maximumAge: 30_000 },
        );
      } catch {
        setError("Couldn't start location sharing.");
      }
    }

    void start();
    return () => {
      cancelled = true;
      if (watchId != null) navigator.geolocation.clearWatch(watchId);
    };
  }, [sharing, name]);

  async function toggleShare() {
    if (sharing) {
      await fetch("/api/family/presence/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ op: "clear" }),
      });
      setSharing(false);
      setMe(null);
      setTick((n) => n + 1);
      return;
    }
    setSharing(true);
  }

  function addSchool() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      void (async () => {
        await fetch("/api/family/presence/", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            op: "place",
            label: "School",
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
            radiusM: 150,
            kind: "school",
          }),
        });
        setTick((n) => n + 1);
      })();
    });
  }

  return (
    <div className="grid gap-4">
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      <label className="grid gap-1 text-sm">
        Display name on the wall
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Melvin" maxLength={40} />
      </label>
      <button type="button" className="btn" onClick={() => void toggleShare()}>
        {sharing ? "Stop sharing location" : "Share my location with the wall"}
      </button>
      {me ? (
        <p className="rounded-xl bg-white p-3 text-sm shadow-sm">
          You look like you&apos;re at <strong>{me.placeLabel}</strong>
          {me.home ? " (home)" : ""}.
        </p>
      ) : null}
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="text-sm font-bold">Family</h2>
        <ul className="mt-2 grid gap-1 text-sm">
          {members.map((m) => (
            <li key={m.memberKey} className="flex justify-between gap-2">
              <span>{m.displayName}</span>
              <span className="truncate text-zinc-500">{m.placeLabel}</span>
            </li>
          ))}
          {!members.length ? <li className="text-zinc-500">Nobody is sharing yet.</li> : null}
        </ul>
      </section>
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="text-sm font-bold">Places</h2>
        <ul className="mt-2 grid gap-1 text-sm">
          {places.map((p) => (
            <li key={p.id}>
              {p.label}{" "}
              <span className="text-zinc-400">
                ({p.kind}, {p.radiusM} m)
              </span>
            </li>
          ))}
        </ul>
        {isAdmin ? (
          <button type="button" className="btn-ghost mt-3 text-sm" onClick={() => void addSchool()}>
            Add School at my current spot
          </button>
        ) : (
          <p className="mt-2 text-xs text-zinc-500">Ask a household admin to add school or work places.</p>
        )}
      </section>
      <p className="text-xs text-zinc-500">Location is optional and only used for Who&apos;s home on your wall. You can stop anytime.</p>
    </div>
  );
}
