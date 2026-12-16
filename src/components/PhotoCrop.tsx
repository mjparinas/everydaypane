"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";

import { clampCrop, cropForAspect, cropPicture, resizeCrop, type CropBox } from "@/lib/photoCrop";
import { decodePicture } from "@/lib/photoUpload";

type Corner = "nw" | "ne" | "sw" | "se";

interface Ask {
  file: File;
  aspect: number | null;
  title: string;
  resolve: (file: Blob | null) => void;
}

const ASPECTS: { id: string; label: string; value: number | null }[] = [
  { id: "free", label: "Free", value: null },
  { id: "square", label: "Square", value: 1 },
  { id: "photo", label: "4:3", value: 4 / 3 },
  { id: "wide", label: "16:9", value: 16 / 9 },
  { id: "tall", label: "3:4", value: 3 / 4 },
];

function CropEditor({
  file,
  aspect: startAspect,
  title,
  onCancel,
  onWhole,
  onCrop,
}: {
  file: File;
  aspect: number | null;
  title: string;
  onCancel: () => void;
  onWhole: () => void;
  onCrop: (box: CropBox) => void;
}) {
  const [url, setUrl] = useState("");
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [aspect, setAspect] = useState<number | null>(startAspect);
  const [box, setBox] = useState<CropBox>({ x: 0, y: 0, w: 0, h: 0 });
  const [error, setError] = useState("");
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ kind: "move" | Corner; x: number; y: number; box: CropBox } | null>(null);

  useEffect(() => {
    let live = true;
    let objectUrl = "";
    void decodePicture(file)
      .then((bitmap) => {
        if (!live) {
          bitmap.close();
          return;
        }
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const full = { w: bitmap.width, h: bitmap.height };
        bitmap.close();
        canvas.toBlob(
          (blob) => {
            if (!live || !blob) return;
            objectUrl = URL.createObjectURL(blob);
            setUrl(objectUrl);
            setSize(full);
            setBox(cropForAspect(full.w, full.h, startAspect));
          },
          "image/jpeg",
          0.86,
        );
      })
      .catch(() => live && setError("That picture couldn't be opened."));
    return () => {
      live = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file, startAspect]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  function imagePoint(e: PointerEvent) {
    const el = stage.current;
    if (!el || !size.w) return { x: 0, y: 0 };
    const r = el.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * size.w, y: ((e.clientY - r.top) / r.height) * size.h };
  }

  function onPointerDown(e: PointerEvent, kind: "move" | Corner) {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const p = imagePoint(e);
    drag.current = { kind, x: p.x, y: p.y, box };
  }

  function onPointerMove(e: PointerEvent) {
    const current = drag.current;
    if (!current) return;
    const p = imagePoint(e);
    const dx = p.x - current.x;
    const dy = p.y - current.y;
    if (current.kind === "move") setBox(clampCrop({ ...current.box, x: current.box.x + dx, y: current.box.y + dy }, size.w, size.h));
    else setBox(resizeCrop(current.box, current.kind, dx, dy, size.w, size.h, aspect));
  }

  function onPointerUp() {
    drag.current = null;
  }

  const pct = (n: number, total: number) => `${(n / Math.max(1, total)) * 100}%`;

  return createPortal(
    <div className="fixed inset-0 z-[80] grid place-items-center bg-black/60 p-4" role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="crop-title"
        className="card grid max-h-[92vh] w-full max-w-lg gap-3 overflow-y-auto p-4 shadow-lg"
      >
        <h2 id="crop-title" className="text-lg font-semibold">
          {title}
        </h2>
        <p className="text-sm text-soft">Drag the box to choose what stays in the photo.</p>
        {error ? (
          <p className="text-sm text-bad">{error}</p>
        ) : (
          <div
            ref={stage}
            className="relative mx-auto w-fit max-w-full touch-none overflow-hidden rounded-xl bg-black"
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            {url ? (
              // eslint-disable-next-line @next/next/no-img-element -- a local preview of the chosen photo
              <img src={url} alt="" className="pointer-events-none block max-h-[52vh] max-w-full" draggable={false} />
            ) : (
              <p className="p-6 text-center text-sm text-white">Opening…</p>
            )}
            {size.w > 0 && (
              <div
                className="absolute border-2 border-white shadow-[0_0_0_9999px_rgb(0_0_0_/_0.45)]"
                style={{ left: pct(box.x, size.w), top: pct(box.y, size.h), width: pct(box.w, size.w), height: pct(box.h, size.h) }}
                onPointerDown={(e) => onPointerDown(e, "move")}
              >
                {(["nw", "ne", "sw", "se"] as const).map((corner) => (
                  <button
                    key={corner}
                    type="button"
                    aria-label={`Resize ${corner}`}
                    className="absolute h-11 w-11 -translate-x-1/2 -translate-y-1/2"
                    style={{
                      left: corner.includes("w") ? "0%" : "100%",
                      top: corner.includes("n") ? "0%" : "100%",
                    }}
                    onPointerDown={(e) => onPointerDown(e, corner)}
                  >
                    <span className="mx-auto block h-3.5 w-3.5 rounded-full border-2 border-white bg-brand" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {startAspect === null && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Crop Shape">
            {ASPECTS.map((a) => (
              <button
                key={a.id}
                type="button"
                className={aspect === a.value ? "btn-primary" : "btn-ghost"}
                aria-pressed={aspect === a.value}
                onClick={() => {
                  setAspect(a.value);
                  if (size.w) setBox(cropForAspect(size.w, size.h, a.value));
                }}
              >
                {a.label}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" disabled={!size.w || Boolean(error)} onClick={() => onCrop(box)}>
            Crop
          </button>
          <button type="button" className="btn-ghost" onClick={onWhole}>
            Use Whole Photo
          </button>
          <button type="button" className="btn-ghost" onClick={onCancel}>
            Skip This Photo
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Opens a crop step for each chosen picture. Resolves null when that picture is skipped. Queues when one is open. */
export function usePhotoCrop() {
  const [ask, setAsk] = useState<Ask | null>(null);
  const askRef = useRef<Ask | null>(null);
  const queueRef = useRef<Ask[]>([]);

  function showNext(next: Ask | null) {
    askRef.current = next;
    setAsk(next);
  }

  function askCrop(file: File, opts?: { aspect?: number | null; title?: string }): Promise<Blob | null> {
    return new Promise((resolve) => {
      const next: Ask = { file, aspect: opts?.aspect ?? null, title: opts?.title ?? "Crop Photo", resolve };
      if (askRef.current) queueRef.current.push(next);
      else showNext(next);
    });
  }

  async function finish(askNow: Ask, box: CropBox | "whole" | null) {
    if (box === null) askNow.resolve(null);
    else if (box === "whole") askNow.resolve(askNow.file);
    else {
      try {
        askNow.resolve(await cropPicture(askNow.file, box));
      } catch {
        askNow.resolve(askNow.file);
      }
    }
    showNext(queueRef.current.shift() ?? null);
  }

  const dialog = ask ? (
    <CropEditor
      file={ask.file}
      aspect={ask.aspect}
      title={ask.title}
      onCancel={() => void finish(ask, null)}
      onWhole={() => void finish(ask, "whole")}
      onCrop={(box) => void finish(ask, box)}
    />
  ) : null;

  return { ask: askCrop, dialog };
}
