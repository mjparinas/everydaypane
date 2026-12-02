import { download, remove, stored, TtsSession } from "@mintplex-labs/piper-tts-web";

// Optional on-device Rhasspy Piper voice ("en_US-amy-medium", ~63 MB), loaded lazily as /display/ttsPiper.js only on
// displays where "Cache Rhasspy Amy Voice on Display" is switched on. Keeps display.js tiny for everyone else.
// The ONNX model and config are cached in the browser's Origin Private File System (OPFS) by piper-tts-web so speech
// stays local and works offline once downloaded.

export const AMY_VOICE_ID = "en_US-amy-medium" as const;

let session: TtsSession | null = null;
let preparing: Promise<boolean> | null = null;
let ready = false;
let playbackAudio: AudioContext | null = null;

function canUseOpfs(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.storage?.getDirectory === "function";
}

/** Downloads (if not already in OPFS) and initializes the Rhasspy Amy session. Returns true when ready to speak. */
export function prepare(): Promise<boolean> {
  if (ready && session) return Promise.resolve(true);
  if (preparing) return preparing;
  preparing = (async () => {
    try {
      if (!canUseOpfs()) return false;
      const cached = await stored();
      if (!cached.includes(AMY_VOICE_ID)) {
        await download(AMY_VOICE_ID);
      }
      const next = await TtsSession.create({ voiceId: AMY_VOICE_ID });
      session = next;
      ready = true;
      return true;
    } catch {
      session = null;
      ready = false;
      return false;
    } finally {
      preparing = null;
    }
  })();
  return preparing;
}

/** Plays a WAV blob using Web Audio when available, falling back to an HTMLAudioElement. */
async function playWav(wav: Blob): Promise<boolean> {
  if (typeof AudioContext !== "undefined") {
    try {
      playbackAudio ??= new AudioContext();
      if (playbackAudio.state === "suspended") await playbackAudio.resume();
      const buf = await playbackAudio.decodeAudioData(await wav.arrayBuffer());
      await new Promise<void>((resolve) => {
        if (!playbackAudio) return resolve();
        const src = playbackAudio.createBufferSource();
        src.buffer = buf;
        src.connect(playbackAudio.destination);
        src.onended = () => resolve();
        src.start();
      });
      return true;
    } catch {
      // Fall through to HTMLAudioElement.
    }
  }
  if (typeof Audio === "undefined") return false;
  const url = URL.createObjectURL(wav);
  try {
    await new Promise<void>((resolve, reject) => {
      const a = new Audio(url);
      a.onended = () => resolve();
      a.onerror = () => reject(new Error("audio error"));
      void a.play().catch(reject);
    });
    return true;
  } catch {
    return false;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Synthesizes and plays text with the cached Rhasspy Amy voice. Returns false if not ready or synthesis failed. */
export async function speak(text: string): Promise<boolean> {
  if (!ready || !session) return false;
  try {
    const wav = await session.predict(text);
    return await playWav(wav);
  } catch {
    return false;
  }
}

/** Removes the cached Rhasspy Amy voice files from OPFS and drops the active session. */
export async function clear(): Promise<void> {
  session = null;
  ready = false;
  try {
    if (canUseOpfs()) await remove(AMY_VOICE_ID);
  } catch {
    // Ignore storage errors if already cleared or unsupported.
  }
}
