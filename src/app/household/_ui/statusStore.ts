"use client";

import { useEffect, useState } from "react";

// A household integration's status (`/api/household/<service>/`), loaded once per page and shared by its Settings
// card and the widget pickers that list its devices. `set` takes what a save answered so every reader updates without
// asking again; `load(true)` asks again.

export interface StatusStore<T> {
  load: (fresh?: boolean) => Promise<T>;
  set: (status: T) => void;
  use: () => T | null;
}

export function statusStore<T>(url: string, failed: T): StatusStore<T> {
  let pending: Promise<T> | null = null;
  const listeners = new Set<(s: T) => void>();

  function set(s: T): void {
    pending = Promise.resolve(s);
    listeners.forEach((l) => l(s));
  }

  function load(fresh = false): Promise<T> {
    if (!pending || fresh) {
      pending = fetch(url)
        .then((r) => (r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error(String(r.status)))))
        .catch(() => failed);
      void pending.then((s) => listeners.forEach((l) => l(s)));
    }
    return pending;
  }

  function use(): T | null {
    const [status, setStatus] = useState<T | null>(null);
    useEffect(() => {
      let live = true;
      const on = (s: T) => {
        if (live) setStatus(s);
      };
      listeners.add(on);
      void load().then(on);
      return () => {
        live = false;
        listeners.delete(on);
      };
    }, []);
    return status;
  }

  return { load, set, use };
}
