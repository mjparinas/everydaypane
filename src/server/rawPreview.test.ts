import { describe, expect, it } from "vitest";

import {
  extractRawPreview,
  isRawPhoto,
  photoStem,
  preferDisplayablePhotos,
  withJpegOrientation,
} from "./rawPreview";

/** Tiny greyscale JPEG (1×1) used as an embedded preview inside a fake ARW. */
const TINY_JPEG = Uint8Array.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xdb, 0x00,
  0x43, 0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08, 0x07, 0x07, 0x07, 0x09, 0x09, 0x08, 0x0a, 0x0c, 0x14, 0x0d, 0x0c, 0x0b, 0x0b, 0x0c,
  0x19, 0x12, 0x13, 0x0f, 0x14, 0x1d, 0x1a, 0x1f, 0x1e, 0x1d, 0x1a, 0x1c, 0x1c, 0x20, 0x24, 0x2e, 0x27, 0x20, 0x22, 0x2c, 0x23, 0x1c, 0x1c,
  0x28, 0x37, 0x29, 0x2c, 0x30, 0x31, 0x34, 0x34, 0x34, 0x1f, 0x27, 0x39, 0x3d, 0x38, 0x32, 0x3c, 0x2e, 0x33, 0x34, 0x32, 0xff, 0xc0, 0x00,
  0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xff, 0xc4, 0x00, 0x14, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x08, 0xff, 0xc4, 0x00, 0x14, 0x10, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x7f, 0xbf, 0xff, 0xd9,
]);

function fakeArw(orientation = 1): Uint8Array {
  // Little-endian TIFF with IFD0 Orientation + JPEGInterchangeFormat pointing at TINY_JPEG.
  const jpegAt = 256;
  const buf = new Uint8Array(jpegAt + TINY_JPEG.length + 64);
  const view = new DataView(buf.buffer);
  view.setUint8(0, 0x49);
  view.setUint8(1, 0x49);
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true); // IFD0 at 8
  const ifd = 8;
  view.setUint16(ifd, 3, true); // three entries
  // Orientation
  let e = ifd + 2;
  view.setUint16(e, 0x0112, true);
  view.setUint16(e + 2, 3, true);
  view.setUint32(e + 4, 1, true);
  view.setUint16(e + 8, orientation, true);
  // JPEGInterchangeFormat
  e += 12;
  view.setUint16(e, 0x0201, true);
  view.setUint16(e + 2, 4, true);
  view.setUint32(e + 4, 1, true);
  view.setUint32(e + 8, jpegAt, true);
  // JPEGInterchangeFormatLength
  e += 12;
  view.setUint16(e, 0x0202, true);
  view.setUint16(e + 2, 4, true);
  view.setUint32(e + 4, 1, true);
  view.setUint32(e + 8, TINY_JPEG.length, true);
  view.setUint32(ifd + 2 + 3 * 12, 0, true);
  buf.set(TINY_JPEG, jpegAt);
  return buf;
}

describe("raw photo helpers", () => {
  it("spots Sony ARW and other camera RAW types", () => {
    expect(isRawPhoto("image/x-sony-arw", "DSC01234.ARW")).toBe(true);
    expect(isRawPhoto("image/jpeg", "DSC01234.JPG")).toBe(false);
    expect(isRawPhoto("image/x-adobe-dng", undefined)).toBe(true);
    expect(isRawPhoto(undefined, "shot.cr3")).toBe(true);
    expect(isRawPhoto("image/png", "x.png")).toBe(false);
  });

  it("stems names so RAW and JPEG twins match", () => {
    expect(photoStem("DSC01234.ARW", "id")).toBe("dsc01234");
    expect(photoStem("DSC01234.JPG", "id")).toBe("dsc01234");
    expect(photoStem(undefined, "only-id")).toBe("only-id");
  });

  it("keeps the JPEG when a RAW twin shares the stem", () => {
    const photos = [
      { id: "raw1", raw: true, stem: "dsc1" },
      { id: "jpg1", stem: "dsc1" },
      { id: "raw2", raw: true, stem: "dsc2" },
    ];
    expect(preferDisplayablePhotos(photos).map((p) => p.id)).toEqual(["jpg1", "raw2"]);
  });
});

describe("extractRawPreview", () => {
  it("reads the embedded JPEG and IFD0 orientation from a TIFF-family RAW", () => {
    const preview = extractRawPreview(fakeArw(6));
    expect(preview).not.toBeNull();
    expect(preview!.orientation).toBe(6);
    expect(preview!.jpeg[0]).toBe(0xff);
    expect(preview!.jpeg[1]).toBe(0xd8);
    // Orientation 6 is written into an EXIF APP1 so the wall browser rotates it.
    expect(preview!.jpeg[2]).toBe(0xff);
    expect(preview!.jpeg[3]).toBe(0xe1);
  });

  it("finds a JPEG by scanning when IFD tags are absent", () => {
    const pad = new Uint8Array(20_000);
    pad.set([0xff, 0xd8, 0xff, 0xe0], 100);
    // Not a real TIFF — extractor should still find a large-enough JPEG region via the scan fallback only if big enough.
    // Build a file that starts as non-TIFF but contains TINY_JPEG (too small for scan) — expect null — then a bigger copy.
    const small = new Uint8Array(1000);
    small.set(TINY_JPEG, 50);
    expect(extractRawPreview(small)).toBeNull();

    const bigJpeg = new Uint8Array(10_000);
    bigJpeg.set(TINY_JPEG.subarray(0, TINY_JPEG.length - 2), 0);
    // Fill middle with non-marker bytes, end with EOI so jpegFrom can close a long region.
    bigJpeg.fill(0x11, TINY_JPEG.length - 2, 9998);
    bigJpeg[9998] = 0xff;
    bigJpeg[9999] = 0xd9;
    const host = new Uint8Array(12_000);
    host.set(bigJpeg, 100);
    const preview = extractRawPreview(host);
    expect(preview).not.toBeNull();
    expect(preview!.jpeg.length).toBeGreaterThan(8_000);
  });

  it("leaves upright JPEGs alone when injecting orientation", () => {
    const same = withJpegOrientation(TINY_JPEG, 1);
    expect(same).toBe(TINY_JPEG);
  });
});
