import "server-only";

import { photosBucket } from "./workersEnv";

export interface StoredObject {
  stream: ReadableStream;
  contentType: string | undefined;
}

const memory = new Map<string, { bytes: Uint8Array; contentType: string }>();

function safePath(pathname: string): string {
  const clean = pathname.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!clean || clean.includes("..") || clean.includes("\0")) throw new Error("Bad object path");
  return clean;
}

function memoryStore(): boolean {
  return Boolean(process.env.VITEST);
}

function localRoot(): string {
  return process.env.PHOTO_STORE_DIR || ".data/photos";
}

async function localFile(pathname: string): Promise<string> {
  const { join } = await import("node:path");
  return join(localRoot(), safePath(pathname));
}

function bytesOf(body: Uint8Array | string): Uint8Array {
  return typeof body === "string" ? new TextEncoder().encode(body) : body;
}

function streamOf(bytes: Uint8Array): ReadableStream {
  return new Response(bytes.slice()).body!;
}

/** True when the photo library can store pictures: R2 in production, local disk or memory otherwise. */
export function objectConfigured(): boolean {
  return true;
}

export async function objectPut(pathname: string, body: Uint8Array | string, contentType: string): Promise<void> {
  const key = safePath(pathname);
  const bucket = photosBucket();
  if (bucket) {
    await bucket.put(key, body, { httpMetadata: { contentType } });
    return;
  }
  const bytes = bytesOf(body);
  if (memoryStore()) {
    memory.set(key, { bytes, contentType });
    return;
  }
  const { mkdir, writeFile } = await import("node:fs/promises");
  const { dirname } = await import("node:path");
  const file = await localFile(key);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, bytes);
  await writeFile(`${file}.type`, contentType);
}

export async function objectGet(pathname: string): Promise<StoredObject | null> {
  const key = safePath(pathname);
  const bucket = photosBucket();
  if (bucket) {
    const obj = await bucket.get(key);
    if (!obj) return null;
    return { stream: obj.body, contentType: obj.httpMetadata?.contentType };
  }
  if (memoryStore()) {
    const hit = memory.get(key);
    return hit ? { stream: streamOf(hit.bytes), contentType: hit.contentType } : null;
  }
  const { readFile } = await import("node:fs/promises");
  const file = await localFile(key);
  try {
    const bytes = new Uint8Array(await readFile(file));
    const contentType = await readFile(`${file}.type`, "utf8").catch(() => undefined);
    return { stream: streamOf(bytes), contentType };
  } catch {
    return null;
  }
}

export async function objectDel(paths: string[]): Promise<void> {
  if (!paths.length) return;
  const keys = paths.map(safePath);
  const bucket = photosBucket();
  if (bucket) {
    await bucket.delete(keys);
    return;
  }
  if (memoryStore()) {
    for (const key of keys) memory.delete(key);
    return;
  }
  const { unlink } = await import("node:fs/promises");
  for (const key of keys) {
    const file = await localFile(key);
    await unlink(file).catch(() => undefined);
    await unlink(`${file}.type`).catch(() => undefined);
  }
}

/** Clears the in-memory store used by unit tests. */
export function resetObjectStoreForTests(): void {
  memory.clear();
}

/** How many objects the in-memory test store holds. */
export function objectStoreSizeForTests(): number {
  return memory.size;
}

/** Keys in the in-memory test store. */
export function objectStoreKeysForTests(): string[] {
  return [...memory.keys()];
}
