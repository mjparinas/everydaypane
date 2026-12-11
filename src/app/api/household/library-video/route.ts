import { loadConfig } from "@/server/config";
import { json, notFound, sameOrigin, unauthorized } from "@/server/http";
import { blobConfigured, finishVideoUpload, MAX_VIDEO_BYTES, putVideoPart, startVideoUpload, VIDEO_CHUNK_BYTES } from "@/server/library";
import { adminFor } from "@/server/viewer";

// Library videos arrive in pieces, because one phone clip is larger than a single request may be.

async function librarySource(accountId: string, req: Request): Promise<string | null> {
  const id = new URL(req.url).searchParams.get("source") ?? "";
  const { config } = await loadConfig(accountId);
  return config.integrations.photos.sources.some((s) => s.id === id && s.kind === "library") ? id : null;
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Not allowed" }, 403);
  const session = await adminFor(req);
  if (!session) return unauthorized();
  const accountId = session.accountId;
  const source = await librarySource(accountId, req);
  if (!source) return json({ error: "Save the album first, then upload to it." }, 404);
  if (!blobConfigured()) return json({ error: "Photo storage isn't set up (BLOB_READ_WRITE_TOKEN)" }, 503);
  const url = new URL(req.url);
  const action = url.searchParams.get("action") ?? "";

  if (action === "start") {
    const body = (await req.json().catch(() => null)) as { bytes?: number; w?: number; h?: number; taken?: string } | null;
    const started = await startVideoUpload(accountId, source, {
      bytes: Number(body?.bytes),
      w: Number(body?.w) || 1280,
      h: Number(body?.h) || 720,
      taken: body?.taken ?? null,
    });
    return started.ok ? json({ id: started.id, chunkBytes: started.chunkBytes }) : json({ error: started.reason }, 400);
  }

  if (action === "part") {
    const length = Number(req.headers.get("content-length") ?? 0);
    if (length > VIDEO_CHUNK_BYTES) return json({ error: "That piece is too large" }, 413);
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (bytes.byteLength > VIDEO_CHUNK_BYTES || bytes.byteLength > MAX_VIDEO_BYTES) return json({ error: "That piece is too large" }, 413);
    const put = await putVideoPart(accountId, url.searchParams.get("upload") ?? "", Number(url.searchParams.get("index")), bytes);
    return put.ok ? json({ ok: true }) : json({ error: put.reason }, 400);
  }

  if (action === "finish") {
    const added = await finishVideoUpload(accountId, url.searchParams.get("upload") ?? "");
    return added.ok ? json({ id: added.photo.id }) : json({ error: added.reason }, 400);
  }

  return notFound();
}
