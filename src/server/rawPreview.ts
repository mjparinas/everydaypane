// Camera RAW files (Sony ARW and other TIFF-family formats) embed a JPEG the camera already white-balanced.
// Amazon's on-the-fly demosaic often ignores that and shows a yellow/warm cast — especially on Sony bodies —
// so the photo proxy prefers this embedded preview over Amazon's viewBox render.

const JPEG_START = 0x0201;
const JPEG_LENGTH = 0x0202;
const SUB_IFDS = 0x014a;
const ORIENTATION = 0x0112;
const SONY_PREVIEW = 0xc51b; // PreviewImageStart in some Sony MakerNote layouts; also checked as a strip offset

const RAW_TYPE =
  /^image\/(?:x-)?(?:sony-arw|canon-cr[23]|nikon-nef|fuji(?:film)?-raf|olympus-orf|panasonic-rw2|pentax-pef|samsung-srw|adobe-dng|minolta-mrw|raw|dcraw)$/i;
const RAW_EXT = /^(arw|srf|sr2|cr2|cr3|nef|nrw|raf|orf|rw2|pef|dng|raw|srw|mrw)$/i;

/** True for camera RAW types Amazon lists as images (Sony ARW, Canon CR2/CR3, …). */
export function isRawPhoto(contentType: string | undefined, nameOrExt: string | undefined): boolean {
  const type = (contentType ?? "").trim();
  if (RAW_TYPE.test(type)) return true;
  const leaf = (nameOrExt ?? "").trim().toLowerCase().split(/[/\\]/).pop() ?? "";
  const ext = leaf.includes(".") ? (leaf.split(".").pop() ?? "") : leaf.replace(/^\./, "");
  return RAW_EXT.test(ext);
}

/** Basename without extension, for matching DSC01234.ARW to DSC01234.JPG. */
export function photoStem(name: string | undefined, id: string): string {
  const leaf = (name ?? "").trim().toLowerCase().split(/[/\\]/).pop() ?? "";
  if (!leaf) return id;
  const dot = leaf.lastIndexOf(".");
  return (dot > 0 ? leaf.slice(0, dot) : leaf) || id;
}

/**
 * When the same shot is stored as RAW and JPEG (or another displayable file), keep the displayable one.
 * Lone RAW files stay so the proxy can serve their embedded JPEG.
 */
export function preferDisplayablePhotos<T extends { id: string; raw?: boolean; stem?: string }>(photos: T[]): T[] {
  const groups = new Map<string, T[]>();
  for (const p of photos) {
    const key = p.stem || p.id;
    const list = groups.get(key);
    if (list) list.push(p);
    else groups.set(key, [p]);
  }
  const out: T[] = [];
  for (const group of groups.values()) {
    const displayable = group.find((p) => !p.raw);
    out.push(displayable ?? group[0]!);
  }
  return out;
}

export type RawPreview = { jpeg: Uint8Array; orientation: number };

/** Largest embedded JPEG preview in a TIFF-family RAW (Sony ARW, NEF, CR2, DNG, …), plus IFD0 orientation. */
export function extractRawPreview(bytes: Uint8Array): RawPreview | null {
  if (bytes.length < 8) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const b0 = view.getUint8(0);
  const b1 = view.getUint8(1);
  let le: boolean;
  if (b0 === 0x49 && b1 === 0x49) le = true;
  else if (b0 === 0x4d && b1 === 0x4d) le = false;
  else return largestJpegScan(bytes, 1);
  if (view.getUint16(2, le) !== 42) return largestJpegScan(bytes, 1);

  const u16 = (at: number) => view.getUint16(at, le);
  const u32 = (at: number) => view.getUint32(at, le);
  const candidates: Uint8Array[] = [];
  let orientation = 1;
  const seen = new Set<number>();

  const walk = (ifdAt: number, depth: number) => {
    if (depth > 8 || ifdAt <= 0 || ifdAt + 2 > bytes.length || seen.has(ifdAt)) return;
    seen.add(ifdAt);
    const count = u16(ifdAt);
    if (count > 512 || ifdAt + 2 + count * 12 + 4 > bytes.length) return;
    let jpegOffset = 0;
    let jpegLength = 0;
    const subIfds: number[] = [];
    for (let i = 0; i < count; i++) {
      const entry = ifdAt + 2 + i * 12;
      const tag = u16(entry);
      const type = u16(entry + 2);
      const n = u32(entry + 4);
      const inline = entry + 8;
      const valueAt = typeSize(type) * n <= 4 ? inline : u32(inline);
      if (tag === ORIENTATION && depth === 0 && type === 3 && n >= 1) {
        const o = u16(typeSize(type) * n <= 4 ? inline : valueAt);
        if (o >= 1 && o <= 8) orientation = o;
      } else if (tag === JPEG_START && n >= 1) jpegOffset = u32(type === 4 ? inline : valueAt) || u32(inline);
      else if (tag === JPEG_LENGTH && n >= 1) jpegLength = u32(type === 4 ? inline : valueAt) || u32(inline);
      else if (tag === SUB_IFDS) {
        for (let s = 0; s < n; s++) {
          const off = n === 1 && typeSize(type) <= 4 ? u32(inline) : u32(valueAt + s * 4);
          if (off) subIfds.push(off);
        }
      } else if ((tag === SONY_PREVIEW || tag === 0x0111) && type === 4 && n >= 1) {
        // StripOffsets / Sony preview start: may point at a JPEG without a length tag nearby.
        const off = u32(typeSize(type) * n <= 4 ? inline : valueAt);
        if (off > 0 && off + 3 < bytes.length && bytes[off] === 0xff && bytes[off + 1] === 0xd8) {
          const slice = jpegFrom(bytes, off);
          if (slice) candidates.push(slice);
        }
      }
    }
    if (jpegOffset > 0 && jpegLength > 16 && jpegOffset + jpegLength <= bytes.length) {
      const slice = bytes.subarray(jpegOffset, jpegOffset + jpegLength);
      if (slice[0] === 0xff && slice[1] === 0xd8) candidates.push(slice);
    }
    for (const sub of subIfds) walk(sub, depth + 1);
    const next = u32(ifdAt + 2 + count * 12);
    if (next) walk(next, depth);
  };

  walk(u32(4), 0);
  if (!candidates.length) {
    const scanned = largestJpegScan(bytes, orientation);
    return scanned;
  }
  candidates.sort((a, b) => b.length - a.length);
  const jpeg = withJpegOrientation(candidates[0]!, orientation);
  return { jpeg, orientation };
}

function typeSize(type: number): number {
  switch (type) {
    case 1:
    case 2:
    case 6:
    case 7:
      return 1;
    case 3:
    case 8:
      return 2;
    case 4:
    case 9:
    case 11:
      return 4;
    case 5:
    case 10:
    case 12:
      return 8;
    default:
      return 1;
  }
}

function jpegFrom(bytes: Uint8Array, start: number): Uint8Array | null {
  if (start < 0 || start + 4 >= bytes.length || bytes[start] !== 0xff || bytes[start + 1] !== 0xd8) return null;
  for (let i = start + 2; i + 1 < bytes.length; i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd9) return bytes.subarray(start, i + 2);
    // Guard against runaway scans through sensor data.
    if (i - start > 12_000_000) break;
  }
  return null;
}

/** Fallback when IFD tags are missing: the largest FF D8 … FF D9 region that looks like a JPEG. */
function largestJpegScan(bytes: Uint8Array, orientation: number): RawPreview | null {
  const found: Uint8Array[] = [];
  for (let i = 0; i + 3 < bytes.length; i++) {
    if (bytes[i] !== 0xff || bytes[i + 1] !== 0xd8 || bytes[i + 2] !== 0xff) continue;
    const slice = jpegFrom(bytes, i);
    if (slice && slice.length > 8_000) found.push(slice);
    if (found.length >= 6) break;
  }
  if (!found.length) return null;
  found.sort((a, b) => b.length - a.length);
  return { jpeg: withJpegOrientation(found[0]!, orientation), orientation };
}

/**
 * Ensure the JPEG carries an EXIF Orientation so the wall's browser rotates Sony previews
 * that were stored in sensor orientation without a tag of their own.
 */
export function withJpegOrientation(jpeg: Uint8Array, orientation: number): Uint8Array {
  if (!orientation || orientation === 1 || jpeg.length < 4 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return jpeg;
  const exif = buildOrientationExif(orientation);
  // Skip an existing APP1 Exif block so we don't leave two orientations.
  let at = 2;
  if (jpeg[at] === 0xff && jpeg[at + 1] === 0xe1 && at + 4 < jpeg.length) {
    const len = (jpeg[at + 2]! << 8) | jpeg[at + 3]!;
    const mark = String.fromCharCode(...jpeg.subarray(at + 4, at + 8));
    if (mark === "Exif" && at + 2 + len <= jpeg.length) at = at + 2 + len;
  }
  const out = new Uint8Array(2 + exif.length + (jpeg.length - at));
  out[0] = 0xff;
  out[1] = 0xd8;
  out.set(exif, 2);
  out.set(jpeg.subarray(at), 2 + exif.length);
  return out;
}

function buildOrientationExif(orientation: number): Uint8Array {
  // APP1: Exif + little-endian TIFF IFD with a single Orientation tag.
  const body = new Uint8Array(2 + 6 + 8 + 2 + 12 + 4);
  // Size includes the size bytes themselves, not the APP1 marker.
  const app1Length = body.length;
  body[0] = (app1Length >> 8) & 0xff;
  body[1] = app1Length & 0xff;
  body.set([0x45, 0x78, 0x69, 0x66, 0x00, 0x00], 2); // Exif\0\0
  const tiff = 8;
  body[tiff] = 0x49;
  body[tiff + 1] = 0x49;
  body[tiff + 2] = 0x2a;
  body[tiff + 3] = 0x00;
  body[tiff + 4] = 8;
  body[tiff + 5] = 0;
  body[tiff + 6] = 0;
  body[tiff + 7] = 0; // offset to first IFD = 8 from TIFF start
  const ifd = tiff + 8;
  body[ifd] = 1;
  body[ifd + 1] = 0; // one entry
  body[ifd + 2] = 0x12;
  body[ifd + 3] = 0x01; // tag Orientation
  body[ifd + 4] = 3;
  body[ifd + 5] = 0; // SHORT
  body[ifd + 6] = 1;
  body[ifd + 7] = 0;
  body[ifd + 8] = 0;
  body[ifd + 9] = 0; // count 1
  body[ifd + 10] = orientation & 0xff;
  body[ifd + 11] = 0;
  body[ifd + 12] = 0;
  body[ifd + 13] = 0;
  // next IFD = 0
  const out = new Uint8Array(2 + body.length);
  out[0] = 0xff;
  out[1] = 0xe1;
  out.set(body, 2);
  return out;
}
