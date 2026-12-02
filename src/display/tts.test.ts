// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BoardMessage } from "@/lib/display/types";

import type { PiperModule } from "./tts";

let feed: ((d: { messages: BoardMessage[] }) => void) | null = null;
const unsub = vi.fn();

vi.mock("./api", () => ({
  subscribe: (_name: string, _every: number, cb: (d: { messages: BoardMessage[] }) => void) => {
    feed = cb;
    return unsub;
  },
}));

const { formatNoteSpeech, noteReader } = await import("./tts");

function note(id: string, createdAt: number, over: Partial<BoardMessage> = {}): BoardMessage {
  return { id, author: "Sam", text: `Note ${id}`, colour: "yellow", pinned: false, createdAt, ...over };
}

const flush = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};

class FakeUtterance {
  text: string;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(text: string) {
    this.text = text;
  }
}

describe("formatNoteSpeech", () => {
  it("prefixes the author when present and skips empty notes", () => {
    expect(formatNoteSpeech({ author: "Sam", text: "Pick up milk" })).toBe("Note from Sam: Pick up milk");
    expect(formatNoteSpeech({ author: "  ", text: "Dinner at 6" })).toBe("Dinner at 6");
    expect(formatNoteSpeech({ author: "Sam", text: "   " })).toBe("");
  });
});

describe("noteReader", () => {
  const spoken: string[] = [];
  const cancel = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    spoken.length = 0;
    cancel.mockClear();
    unsub.mockClear();
    feed = null;
    Object.defineProperty(window, "SpeechSynthesisUtterance", { value: FakeUtterance, configurable: true, writable: true });
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      writable: true,
      value: {
        speak: (u: FakeUtterance) => {
          spoken.push(u.text);
          u.onend?.();
        },
        cancel,
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("skips existing notes on load and reads newly pushed notes in order via system TTS", async () => {
    const loadPiper = vi.fn<() => Promise<PiperModule | null>>(() => Promise.resolve(null));
    const reader = noteReader({ cacheAmy: false, loadPiper });

    // Initial board load: nothing spoken.
    feed!({ messages: [note("old", 100)] });
    await flush();
    expect(spoken).toEqual([]);
    expect(loadPiper).not.toHaveBeenCalled();

    // Two new notes arrive out of order: read oldest first.
    feed!({ messages: [note("b", 300, { author: "Mel", text: "Home soon" }), note("a", 200), note("old", 100)] });
    await flush();
    expect(spoken).toEqual(["Note from Sam: Note a", "Note from Mel: Home soon"]);

    // Same snapshot again: nothing repeated.
    feed!({ messages: [note("b", 300, { author: "Mel", text: "Home soon" }), note("a", 200), note("old", 100)] });
    await flush();
    expect(spoken).toHaveLength(2);

    reader.stop();
    expect(unsub).toHaveBeenCalledTimes(1);
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it("caches Rhasspy Amy lazily when enabled, uses it when ready, and clears it when turned off", async () => {
    const amySpoken: string[] = [];
    const piper: PiperModule = {
      prepare: vi.fn(() => Promise.resolve(true)),
      speak: vi.fn(async (text: string) => {
        amySpoken.push(text);
        return true;
      }),
      clear: vi.fn(() => Promise.resolve()),
    };
    const loadPiper = vi.fn(() => Promise.resolve(piper));

    const reader = noteReader({ cacheAmy: true, loadPiper });
    await flush();
    expect(loadPiper).toHaveBeenCalledTimes(1);
    expect(piper.prepare).toHaveBeenCalledTimes(1);

    feed!({ messages: [note("old", 100)] });
    feed!({ messages: [note("new1", 200, { text: "Trash night" }), note("old", 100)] });
    await flush();
    expect(amySpoken).toEqual(["Note from Sam: Trash night"]);
    expect(spoken).toEqual([]);

    // Switching off Amy clears the cached OPFS voice and falls back to system TTS for the next note.
    reader.update({ cacheAmy: false });
    await flush();
    expect(piper.clear).toHaveBeenCalledTimes(1);

    feed!({ messages: [note("new2", 300, { text: "Back to system" }), note("new1", 200)] });
    await flush();
    expect(spoken).toEqual(["Note from Sam: Back to system"]);
    reader.stop();
  });

  it("falls back to system TTS if Amy is still downloading or fails to synthesize", async () => {
    const piper: PiperModule = {
      prepare: vi.fn(() => Promise.resolve(true)),
      speak: vi.fn(() => Promise.resolve(false)),
      clear: vi.fn(() => Promise.resolve()),
    };
    const reader = noteReader({ cacheAmy: true, loadPiper: () => Promise.resolve(piper) });
    await flush();

    feed!({ messages: [] });
    feed!({ messages: [note("n1", 200, { text: "Fallback test" })] });
    await flush();
    expect(piper.speak).toHaveBeenCalledWith("Note from Sam: Fallback test");
    expect(spoken).toEqual(["Note from Sam: Fallback test"]);
    reader.stop();
  });
});
