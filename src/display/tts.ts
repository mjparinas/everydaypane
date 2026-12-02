import type { BoardMessage } from "@/lib/display/types";

import { subscribe } from "./api";

// Reads new message board notes aloud on the display (Melvin, 2026-12-01).
// Uses the browser's built-in system TTS (`window.speechSynthesis`) by default, with an optional toggle to cache the
// Rhasspy Piper Amy voice on the display via the lazy-loaded `ttsPiper.js` module. If Amy is still downloading or
// unavailable, playback falls back to system TTS so no note is missed.

const AMY_CACHED_KEY = "ep-tts-amy-cached";
const SPEECH_TIMEOUT_MS = 30_000;

export interface PiperModule {
  prepare: () => Promise<boolean>;
  speak: (text: string) => Promise<boolean>;
  clear: () => Promise<void>;
}

export interface NoteReaderOptions {
  cacheAmy: boolean;
  /** Optional hook for tests to inject a mock lazy Piper module. */
  loadPiper?: () => Promise<PiperModule | null>;
}

function readFlag(): boolean {
  try {
    return localStorage.getItem(AMY_CACHED_KEY) === "1";
  } catch {
    return false;
  }
}

function writeFlag(cached: boolean) {
  try {
    if (cached) localStorage.setItem(AMY_CACHED_KEY, "1");
    else localStorage.removeItem(AMY_CACHED_KEY);
  } catch {
    // Private mode or full storage.
  }
}

/** Formats a board note for speech: "Note from Sam: Pick up milk", or just the note text if no author is set. */
export function formatNoteSpeech(m: Pick<BoardMessage, "author" | "text">): string {
  const text = m.text.trim();
  if (!text) return "";
  const author = m.author.trim();
  return author ? `Note from ${author}: ${text}` : text;
}

/** Speaks a string with the browser's system TTS. Resolves when speech finishes, errors, or times out. */
export function speakSystem(text: string): Promise<void> {
  if (!text || typeof window === "undefined" || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
    return Promise.resolve();
  }
  const synth = window.speechSynthesis;
  return new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(finish, SPEECH_TIMEOUT_MS);
    try {
      const utter = new SpeechSynthesisUtterance(text);
      utter.onend = finish;
      utter.onerror = finish;
      synth.speak(utter);
    } catch {
      finish();
    }
  });
}

function defaultLoadPiper(): Promise<PiperModule | null> {
  // Runtime URL so esbuild leaves ttsPiper.js as its own lazy file instead of bundling it into display.js.
  const url = new URL("ttsPiper.js" + new URL(import.meta.url).search, import.meta.url).href;
  return (import(url) as Promise<PiperModule>).catch(() => null);
}

const newestOf = (messages: BoardMessage[]) => messages.reduce((n, m) => Math.max(n, m.createdAt), 0);

/**
 * Watches the shared `messages` feed and reads newly posted notes aloud in order.
 * Notes already on the board when the display loads are remembered and skipped, so reloads never re-read old notes.
 */
export function noteReader(opts: NoteReaderOptions): { update: (next: { cacheAmy: boolean }) => void; stop: () => void } {
  const loader = opts.loadPiper ?? defaultLoadPiper;
  let cacheAmy = opts.cacheAmy;
  let piperPromise: Promise<PiperModule | null> | null = null;
  let piper: PiperModule | null = null;
  let amyReady = false;
  let since: number | null = null;
  let seen = new Set<string>();
  const queue: string[] = [];
  let speaking = false;
  let stopped = false;

  const loadPiper = (): Promise<PiperModule | null> => {
    if (piper) return Promise.resolve(piper);
    piperPromise ??= loader().then((m) => {
      piper = m;
      return m;
    });
    return piperPromise;
  };

  const syncAmy = () => {
    if (stopped) return;
    if (cacheAmy) {
      void loadPiper().then(async (m) => {
        if (!m || stopped || !cacheAmy) return;
        const ok = await m.prepare();
        if (!stopped && cacheAmy && ok) {
          amyReady = true;
          writeFlag(true);
        }
      });
    } else {
      amyReady = false;
      if (readFlag()) {
        writeFlag(false);
        void loadPiper().then((m) => m?.clear());
      }
    }
  };

  const drain = async () => {
    if (speaking || stopped) return;
    speaking = true;
    try {
      while (!stopped && queue.length > 0) {
        const next = queue.shift()!;
        let spoke = false;
        if (cacheAmy && amyReady && piper) {
          spoke = await piper.speak(next);
        }
        if (!spoke && !stopped) {
          await speakSystem(next);
        }
      }
    } finally {
      speaking = false;
    }
  };

  syncAmy();

  const stopFeed = subscribe<{ messages: BoardMessage[] }>("messages", 30_000, (data) => {
    if (stopped) return;
    if (since === null) {
      // First snapshot: record what is already on the board so we only read notes pushed after this display loaded.
      since = newestOf(data.messages);
      seen = new Set(data.messages.map((m) => m.id));
      return;
    }
    const fresh = data.messages.filter((m) => m.createdAt > since! && !seen.has(m.id)).sort((a, b) => a.createdAt - b.createdAt);
    const onBoard = new Set(data.messages.map((m) => m.id));
    seen = new Set([...seen].filter((id) => onBoard.has(id)));
    for (const m of fresh) {
      seen.add(m.id);
      if (m.createdAt > since) since = m.createdAt;
      const line = formatNoteSpeech(m);
      if (line) queue.push(line);
    }
    if (queue.length > 0) void drain();
  });

  return {
    update(next) {
      if (next.cacheAmy === cacheAmy) return;
      cacheAmy = next.cacheAmy;
      syncAmy();
    },
    stop() {
      stopped = true;
      stopFeed();
      queue.length = 0;
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore browser cancel errors.
        }
      }
    },
  };
}
