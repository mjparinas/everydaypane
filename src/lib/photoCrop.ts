// Crop geometry for a photo about to be uploaded. Coordinates are pixels of the oriented picture.

export interface CropBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

const MIN = 16;

export function clampCrop(box: CropBox, imgW: number, imgH: number, aspect: number | null = null): CropBox {
  if (aspect && aspect > 0) {
    // Keep the locked ratio when the box hits an edge (free clamp alone would squash it).
    let w = Math.min(imgW, Math.max(MIN, box.w));
    let h = w / aspect;
    if (h < MIN) {
      h = MIN;
      w = h * aspect;
    }
    if (h > imgH) {
      h = imgH;
      w = h * aspect;
      if (w > imgW) {
        w = imgW;
        h = w / aspect;
      }
    }
    return {
      x: Math.min(Math.max(0, box.x), Math.max(0, imgW - w)),
      y: Math.min(Math.max(0, box.y), Math.max(0, imgH - h)),
      w,
      h,
    };
  }
  const w = Math.min(imgW, Math.max(MIN, box.w));
  const h = Math.min(imgH, Math.max(MIN, box.h));
  return {
    x: Math.min(Math.max(0, box.x), Math.max(0, imgW - w)),
    y: Math.min(Math.max(0, box.y), Math.max(0, imgH - h)),
    w,
    h,
  };
}

/** A centred crop that fills as much of the picture as the aspect allows. Null keeps the whole picture. */
export function cropForAspect(imgW: number, imgH: number, aspect: number | null): CropBox {
  if (!aspect || aspect <= 0) return { x: 0, y: 0, w: imgW, h: imgH };
  let w = imgW;
  let h = w / aspect;
  if (h > imgH) {
    h = imgH;
    w = h * aspect;
  }
  return clampCrop({ x: (imgW - w) / 2, y: (imgH - h) / 2, w, h }, imgW, imgH, aspect);
}

export function resizeCrop(
  box: CropBox,
  corner: "nw" | "ne" | "sw" | "se",
  dx: number,
  dy: number,
  imgW: number,
  imgH: number,
  aspect: number | null,
): CropBox {
  let { x, y, w, h } = box;
  if (corner === "se") {
    w += dx;
    h += dy;
  } else if (corner === "sw") {
    x += dx;
    w -= dx;
    h += dy;
  } else if (corner === "ne") {
    y += dy;
    w += dx;
    h -= dy;
  } else {
    x += dx;
    y += dy;
    w -= dx;
    h -= dy;
  }
  if (aspect && aspect > 0) {
    h = w / aspect;
    if (corner === "ne" || corner === "nw") y = box.y + box.h - h;
    if (corner === "sw" || corner === "nw") x = box.x + box.w - w;
  }
  return clampCrop({ x, y, w, h }, imgW, imgH, aspect);
}

export async function cropPicture(source: Blob, box: CropBox): Promise<Blob> {
  const { decodePicture } = await import("./photoUpload");
  const bitmap = await decodePicture(source);
  const crop = clampCrop(box, bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(crop.w));
  canvas.height = Math.max(1, Math.round(crop.h));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas");
  ctx.drawImage(bitmap, crop.x, crop.y, crop.w, crop.h, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.92));
  if (!blob) throw new Error("Couldn't crop that picture");
  return blob;
}
