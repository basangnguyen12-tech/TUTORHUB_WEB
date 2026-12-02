import {
  findImageMetadata,
  LAVIE_FILE_LIMIT,
  LAVIE_IMAGE_EDGE,
  LavieAttachmentError,
  MiB,
} from "./lavieAttachmentRules";

/**
 * LAVIE-02B: photos of homework are redrawn on a canvas (long edge ≤ 1600 px,
 * never enlarged). Re-encoding keeps only pixels, so EXIF, GPS and XMP are
 * gone; `findImageMetadata` checks the result before anything is uploaded.
 */

export interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  close(): void;
}

export interface ImageCodec {
  decode(file: Blob): Promise<DecodedImage>;
  canvas(width: number, height: number): HTMLCanvasElement;
}

export interface NormalizedImage {
  blob: Blob;
  mediaType: "image/webp" | "image/jpeg" | "image/png";
  width: number;
  height: number;
}

/** Small PNGs (diagrams, screenshots) stay lossless. */
const LOSSLESS_PNG_LIMIT = 1.5 * MiB;

export function targetSize(width: number, height: number, edge: number) {
  const scale = Math.min(1, edge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

async function decodeWithElement(file: Blob): Promise<DecodedImage> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      close: () => undefined,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const browserImageCodec: ImageCodec = {
  async decode(file) {
    if (typeof createImageBitmap === "function") {
      try {
        // Applies the EXIF orientation, so rotated phone photos stay upright.
        const bitmap = await createImageBitmap(file, {
          imageOrientation: "from-image",
        });
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          close: () => bitmap.close(),
        };
      } catch {
        // Fall back to <img> decoding below.
      }
    }
    return decodeWithElement(file);
  },
  canvas(width, height) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  },
};

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number,
) {
  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, type, quality);
  });
}

/** WebP 0.88 where the browser can encode it, otherwise JPEG 0.9. */
export async function encodeCanvas(
  canvas: HTMLCanvasElement,
  lossless = false,
): Promise<Pick<NormalizedImage, "blob" | "mediaType">> {
  if (lossless) {
    const png = await canvasToBlob(canvas, "image/png");
    if (png?.type === "image/png") return { blob: png, mediaType: "image/png" };
  }
  const webp = await canvasToBlob(canvas, "image/webp", 0.88);
  if (webp?.type === "image/webp")
    return { blob: webp, mediaType: "image/webp" };
  const jpeg = await canvasToBlob(canvas, "image/jpeg", 0.9);
  if (jpeg?.type === "image/jpeg")
    return { blob: jpeg, mediaType: "image/jpeg" };
  throw new LavieAttachmentError("unsupported_media_type");
}

function release(canvas: HTMLCanvasElement) {
  // Frees the backing store at once on memory-starved devices.
  canvas.width = 0;
  canvas.height = 0;
}

export async function assertNoMetadata(blob: Blob) {
  if (findImageMetadata(new Uint8Array(await blob.arrayBuffer())))
    throw new LavieAttachmentError("exif_metadata_present");
}

export async function normalizeLavieImage(
  file: Blob,
  options: { codec?: ImageCodec; edge?: number; signal?: AbortSignal } = {},
): Promise<NormalizedImage> {
  const codec = options.codec ?? browserImageCodec;
  const edge = options.edge ?? LAVIE_IMAGE_EDGE;
  let decoded: DecodedImage;
  try {
    decoded = await codec.decode(file);
  } catch {
    throw new LavieAttachmentError("unsupported_media_type");
  }
  options.signal?.throwIfAborted();
  try {
    if (decoded.width < 1 || decoded.height < 1)
      throw new LavieAttachmentError("unsupported_media_type");
    const size = targetSize(decoded.width, decoded.height, edge);
    const lossless =
      file.type === "image/png" &&
      file.size <= LOSSLESS_PNG_LIMIT &&
      size.width === decoded.width &&
      size.height === decoded.height;
    const canvas = codec.canvas(size.width, size.height);
    try {
      const context = canvas.getContext("2d");
      if (!context) throw new LavieAttachmentError("unsupported_media_type");
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      if (!lossless) {
        // A JPEG fallback has no alpha: paper-white, not black.
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, size.width, size.height);
      }
      context.drawImage(decoded.source, 0, 0, size.width, size.height);
      const encoded = await encodeCanvas(canvas, lossless);
      options.signal?.throwIfAborted();
      if (encoded.blob.size > LAVIE_FILE_LIMIT)
        throw new LavieAttachmentError("size_limit_exceeded");
      await assertNoMetadata(encoded.blob);
      return { ...encoded, ...size };
    } finally {
      release(canvas);
    }
  } finally {
    decoded.close();
  }
}
