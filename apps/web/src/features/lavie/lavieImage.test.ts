import { describe, expect, it, vi } from "vitest";
import {
  findImageMetadata,
  LavieAttachmentError,
} from "./lavieAttachmentRules";
import { prepareLavieFile } from "./lavieAttachmentUpload";
import {
  normalizeLavieImage,
  targetSize,
  type DecodedImage,
  type ImageCodec,
} from "./lavieImage";

/** A JPEG whose APP1 marker carries EXIF (with a GPS-looking payload). */
function jpegWithExif() {
  const payload = Array.from("Exif\u0000\u0000GPS 21.0285N 105.8542E", (c) =>
    c.charCodeAt(0),
  );
  const length = payload.length + 2;
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xe1,
    length >> 8,
    length & 0xff,
    ...payload,
    0xff,
    0xda,
    0xff,
    0xd9,
  ]);
}

/** What a canvas encoder emits: pixels only, no metadata chunks. */
function cleanWebp() {
  const chunk = [0x56, 0x50, 0x38, 0x20, 2, 0, 0, 0, 0, 0]; // "VP8 "
  return new Uint8Array([
    ...Array.from("RIFF", (c) => c.charCodeAt(0)),
    4 + chunk.length,
    0,
    0,
    0,
    ...Array.from("WEBP", (c) => c.charCodeAt(0)),
    ...chunk,
  ]);
}

interface FakeCanvas {
  width: number;
  height: number;
  drawn: { width: number; height: number } | null;
  filled: boolean;
  requested: string[];
}

function fakeCodec(
  source: { width: number; height: number },
  encode: (type: string) => Blob | null = (type) =>
    type === "image/webp" ? new Blob([cleanWebp()], { type }) : null,
) {
  const canvases: FakeCanvas[] = [];
  const closed = vi.fn();
  const codec: ImageCodec = {
    async decode(): Promise<DecodedImage> {
      return {
        close: closed,
        height: source.height,
        source: {} as CanvasImageSource,
        width: source.width,
      };
    },
    canvas(width, height) {
      const state: FakeCanvas = {
        drawn: null,
        filled: false,
        height,
        requested: [],
        width,
      };
      canvases.push(state);
      const context = {
        drawImage: (
          _: unknown,
          _x: number,
          _y: number,
          w: number,
          h: number,
        ) => {
          state.drawn = { height: h, width: w };
        },
        fillRect: () => {
          state.filled = true;
        },
        fillStyle: "",
        imageSmoothingEnabled: false,
        imageSmoothingQuality: "low",
      };
      const canvas = {
        get height() {
          return state.height;
        },
        set height(value: number) {
          state.height = value;
        },
        get width() {
          return state.width;
        },
        set width(value: number) {
          state.width = value;
        },
        getContext: () => context,
        toBlob: (done: (blob: Blob | null) => void, type: string) => {
          state.requested.push(type);
          done(encode(type));
        },
      };
      return canvas as unknown as HTMLCanvasElement;
    },
  };
  return { canvases, closed, codec };
}

describe("targetSize", () => {
  it("brings the long edge to 1600 px and never enlarges", () => {
    expect(targetSize(4000, 3000, 1600)).toEqual({ height: 1200, width: 1600 });
    expect(targetSize(1200, 4800, 1600)).toEqual({ height: 1600, width: 400 });
    expect(targetSize(800, 600, 1600)).toEqual({ height: 600, width: 800 });
  });
});

describe("normalizeLavieImage", () => {
  it("redraws a phone photo at ≤ 1600 px without its EXIF/GPS", async () => {
    const input = new Blob([jpegWithExif()], { type: "image/jpeg" });
    expect(findImageMetadata(jpegWithExif())).toBe(true);
    const { canvases, closed, codec } = fakeCodec({
      height: 3000,
      width: 4000,
    });

    const image = await normalizeLavieImage(input, { codec });

    expect(image).toMatchObject({
      height: 1200,
      mediaType: "image/webp",
      width: 1600,
    });
    expect(canvases[0]?.drawn).toEqual({ height: 1200, width: 1600 });
    // Paper-white behind the photo, in case the encoder has no alpha.
    expect(canvases[0]?.filled).toBe(true);
    const output = new Uint8Array(await image.blob.arrayBuffer());
    expect(findImageMetadata(output)).toBe(false);
    // Bitmap and canvas memory are given back at once.
    expect(closed).toHaveBeenCalled();
    expect(canvases[0]?.width).toBe(0);
  });

  it("keeps a small PNG lossless", async () => {
    const png = new Blob([new Uint8Array(64)], { type: "image/png" });
    const pngBytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
    const { canvases, codec } = fakeCodec(
      { height: 400, width: 640 },
      (type) => (type === "image/png" ? new Blob([pngBytes], { type }) : null),
    );
    const image = await normalizeLavieImage(png, { codec });
    expect(image.mediaType).toBe("image/png");
    expect(canvases[0]?.requested).toEqual(["image/png"]);
    expect(canvases[0]?.filled).toBe(false);
  });

  it("falls back to JPEG where WebP cannot be encoded", async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0xff, 0xd9]);
    const { canvases, codec } = fakeCodec(
      { height: 900, width: 1200 },
      (type) => (type === "image/jpeg" ? new Blob([jpeg], { type }) : null),
    );
    const image = await normalizeLavieImage(
      new Blob([new Uint8Array(10)], { type: "image/jpeg" }),
      { codec },
    );
    expect(image.mediaType).toBe("image/jpeg");
    expect(canvases[0]?.requested).toEqual(["image/webp", "image/jpeg"]);
  });

  it("refuses an encoder result that still carries metadata", async () => {
    const { codec } = fakeCodec({ height: 10, width: 10 }, (type) =>
      type === "image/webp" ? null : new Blob([jpegWithExif()], { type }),
    );
    await expect(
      normalizeLavieImage(
        new Blob([new Uint8Array(4)], { type: "image/jpeg" }),
        {
          codec,
        },
      ),
    ).rejects.toMatchObject({ code: "exif_metadata_present" });
  });

  it("reports an image the browser cannot decode", async () => {
    const codec: ImageCodec = {
      canvas: () => {
        throw new Error("unused");
      },
      decode: () => Promise.reject(new Error("bad image")),
    };
    const failure = normalizeLavieImage(new Blob(["x"]), { codec });
    await expect(failure).rejects.toBeInstanceOf(LavieAttachmentError);
    await expect(failure).rejects.toMatchObject({
      code: "unsupported_media_type",
    });
  });
});

describe("prepareLavieFile", () => {
  it("renames a normalized photo after its new type", async () => {
    const { codec } = fakeCodec({ height: 3000, width: 4000 });
    const prepared = await prepareLavieFile(
      new File([jpegWithExif()], "IMG_2041.JPG", { type: "image/jpeg" }),
      { kind: "image", reader: "image" },
      { codec, scanBudget: 8 },
    );
    expect(prepared.main).toMatchObject({
      displayName: "IMG_2041.webp",
      kind: "image",
      mediaType: "image/webp",
    });
    expect(prepared.preview).toBe(prepared.main.blob);
  });

  it("sends text with its canonical type and a 200 KiB prefix", async () => {
    const text = `a,b\n${"ă".repeat(150 * 1024)}`;
    const prepared = await prepareLavieFile(
      new File([text], "diem.csv", { type: "application/vnd.ms-excel" }),
      { kind: "text", mediaType: "text/csv", reader: "text" },
      { scanBudget: 0 },
    );
    expect(prepared.main.blob.type).toBe("text/csv");
    expect(prepared.main.mediaType).toBe("text/csv");
    expect(
      new TextEncoder().encode(prepared.main.extractedText).byteLength,
    ).toBeLessThanOrEqual(200 * 1024);
  });

  it("refuses empty, oversized and non-UTF-8 files before upload", async () => {
    const plan = {
      kind: "code",
      mediaType: "text/x-python",
      reader: "text",
    } as const;
    await expect(
      prepareLavieFile(new File([], "a.py"), plan, { scanBudget: 0 }),
    ).rejects.toMatchObject({ code: "empty_file" });
    await expect(
      prepareLavieFile(
        new File([new Uint8Array([0xff, 0xfe, 0x00])], "a.py"),
        plan,
        { scanBudget: 0 },
      ),
    ).rejects.toMatchObject({ code: "not_utf8" });
    const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "a.py");
    await expect(
      prepareLavieFile(big, plan, { scanBudget: 0 }),
    ).rejects.toMatchObject({ code: "size_limit_exceeded" });
  });
});
