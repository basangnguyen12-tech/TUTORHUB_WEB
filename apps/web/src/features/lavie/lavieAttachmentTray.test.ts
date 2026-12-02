import type { LavieAttachment } from "@tutorhub/api-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LavieAttachmentError } from "./lavieAttachmentRules";
import {
  createLavieTray,
  pastedFiles,
  summarizeTray,
  trayRestorePoint,
  type LavieTrayDeps,
} from "./lavieAttachmentTray";
import type { PreparedFile } from "./lavieAttachmentUpload";

function attachment(
  id: string,
  kind: LavieAttachment["kind"] = "image",
  status: LavieAttachment["status"] = "ready",
): LavieAttachment {
  return {
    display_name: `${id}.webp`,
    id,
    kind,
    media_type: kind === "image" ? "image/webp" : "application/pdf",
    size_bytes: 1000,
    status,
    version: 1,
  };
}

function prepared(file: File, pages = 0): PreparedFile {
  return {
    main: {
      blob: file,
      clientID: crypto.randomUUID(),
      displayName: file.name,
      kind: file.name.endsWith(".pdf") ? "pdf" : "image",
      mediaType: file.type,
    },
    pages: Array.from({ length: pages }, (_, index) => ({
      blob: new Blob(["p"]),
      clientID: crypto.randomUUID(),
      displayName: `p${index + 1}.webp`,
      kind: "pdf_page_image" as const,
      mediaType: "image/webp",
      pageNumber: index + 1,
    })),
    skippedScans: 0,
    ...(file.type.startsWith("image/") ? { preview: file } : {}),
  };
}

/** Lets queued promises (prepare → upload → ready) settle. */
async function settle() {
  for (let index = 0; index < 10; index += 1) await Promise.resolve();
}

function deps(overrides: Partial<LavieTrayDeps> = {}): LavieTrayDeps {
  return {
    prepare: vi.fn((file: File) => Promise.resolve(prepared(file))),
    upload: vi.fn((_tenant: string, file: PreparedFile) =>
      Promise.resolve({
        attachment: attachment(`a-${file.main.displayName}`, file.main.kind),
        pages: file.pages.map((page) =>
          attachment(`page-${page.pageNumber}`, "pdf_page_image"),
        ),
      }),
    ),
    ...overrides,
  };
}

const photo = (name = "de.jpg") =>
  new File([new Uint8Array(8)], name, { type: "image/jpeg" });

beforeEach(() => {
  vi.stubGlobal(
    "URL",
    Object.assign(URL, {
      createObjectURL: vi.fn(() => "blob:preview"),
      revokeObjectURL: vi.fn(),
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createLavieTray", () => {
  it("reads and uploads one file at a time, then marks it ready", async () => {
    let release = (): void => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const tray = createLavieTray(
      [],
      deps({
        prepare: vi.fn(async (file: File) => {
          await gate;
          return prepared(file);
        }),
      }),
    );
    tray.setTenant("tenant-1");
    tray.activate();
    tray.add([photo("a.jpg"), photo("b.jpg")]);
    await settle();
    expect(tray.getSnapshot().map((item) => item.status)).toEqual([
      "reading",
      "queued",
    ]);
    release();
    await settle();
    await settle();
    const items = tray.getSnapshot();
    expect(items.map((item) => item.status)).toEqual(["ready", "ready"]);
    expect(items[0]?.previewURL).toBe("blob:preview");
    expect(summarizeTray(items)).toMatchObject({
      attachmentIDs: ["a-a.jpg", "a-b.jpg"],
      busy: false,
    });
  });

  it("sends the scanned pages of a new PDF with it", async () => {
    const tray = createLavieTray(
      [],
      deps({
        prepare: vi.fn((file: File) => Promise.resolve(prepared(file, 2))),
      }),
    );
    tray.activate();
    tray.add([new File(["%PDF-"], "de.pdf", { type: "application/pdf" })]);
    await settle();
    await settle();
    const summary = summarizeTray(tray.getSnapshot());
    expect(summary.attachmentIDs).toEqual(["a-de.pdf", "page-1", "page-2"]);
    // The question shows the PDF card, not its page images.
    expect(summary.attachments.map((item) => item.id)).toEqual(["a-de.pdf"]);
  });

  it("refuses files over the per-question limits and unsupported types", () => {
    const tray = createLavieTray([], deps());
    tray.add([1, 2, 3, 4, 5].map((index) => photo(`${index}.jpg`)));
    tray.add([new File(["x"], "virus.exe")]);
    const items = tray.getSnapshot();
    expect(items.filter((item) => item.status === "error")).toEqual([
      expect.objectContaining({ error: "limit_images", name: "5.jpg" }),
      expect.objectContaining({
        error: "unsupported_media_type",
        name: "virus.exe",
      }),
    ]);
  });

  it("offers Retry for a network failure and keeps the prepared bytes", async () => {
    const prepare = vi.fn((file: File) => Promise.resolve(prepared(file)));
    const upload = vi
      .fn<LavieTrayDeps["upload"]>()
      .mockRejectedValueOnce(new LavieAttachmentError("network"))
      .mockResolvedValueOnce({ attachment: attachment("a-1"), pages: [] });
    const tray = createLavieTray([], { prepare, upload });
    tray.activate();
    tray.add([photo()]);
    await settle();
    const [failed] = tray.getSnapshot();
    expect(failed).toMatchObject({
      error: "network",
      retryable: true,
      status: "error",
    });
    tray.retry(failed?.id ?? "");
    await settle();
    expect(tray.getSnapshot()[0]?.status).toBe("ready");
    expect(prepare).toHaveBeenCalledTimes(1);
  });

  it("does not offer Retry for a file the server refused", async () => {
    const tray = createLavieTray(
      [],
      deps({
        upload: vi.fn(() =>
          Promise.reject(new LavieAttachmentError("exif_metadata_present")),
        ),
      }),
    );
    tray.activate();
    tray.add([photo()]);
    await settle();
    expect(tray.getSnapshot()[0]).toMatchObject({
      error: "exif_metadata_present",
      retryable: false,
    });
  });

  it("aborts a file removed while it is read and frees its thumbnail", async () => {
    let seen: AbortSignal | undefined;
    const tray = createLavieTray(
      [],
      deps({
        prepare: vi.fn(
          (_file: File, _plan, options) =>
            new Promise<PreparedFile>((_, reject) => {
              seen = options.signal;
              options.signal?.addEventListener("abort", () =>
                reject(new DOMException("aborted", "AbortError")),
              );
            }),
        ),
      }),
    );
    tray.activate();
    tray.add([photo()]);
    await settle();
    const [item] = tray.getSnapshot();
    tray.remove(item?.id ?? "");
    expect(seen?.aborted).toBe(true);
    expect(tray.getSnapshot()).toEqual([]);
  });

  it("hands files to a submission and takes them back if it fails", async () => {
    const tray = createLavieTray([], deps());
    tray.activate();
    tray.add([photo()]);
    await settle();
    const snapshot = tray.detach();
    expect(tray.getSnapshot()).toEqual([]);
    tray.restore(snapshot);
    expect(tray.getSnapshot()).toHaveLength(1);
    const again = tray.detach();
    tray.discard(again);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");
  });

  it("starts an edit from the question's files; expired ones cannot be sent", () => {
    const tray = createLavieTray([
      { attachment: attachment("kept", "image", "attached") },
      { attachment: attachment("old", "pdf", "expired") },
    ]);
    const items = tray.getSnapshot();
    expect(items.map((item) => [item.status, item.existing])).toEqual([
      ["ready", true],
      ["error", false],
    ]);
    expect(summarizeTray(items).attachmentIDs).toEqual(["kept"]);
  });

  it("restores an edit with the pages of a new PDF", () => {
    const pages = [attachment("p1", "pdf_page_image")];
    const first = createLavieTray([
      { attachment: attachment("pdf", "pdf"), pages },
    ]);
    const point = trayRestorePoint(first.getSnapshot());
    const second = createLavieTray(point);
    expect(summarizeTray(second.getSnapshot()).attachmentIDs).toEqual([
      "pdf",
      "p1",
    ]);
  });

  it("stays usable after a StrictMode unmount/remount", async () => {
    const tray = createLavieTray([], deps());
    tray.activate();
    tray.dispose();
    tray.activate();
    tray.add([photo()]);
    await settle();
    expect(tray.getSnapshot()[0]?.status).toBe("ready");
  });
});

describe("pastedFiles", () => {
  function clipboard(text: string, files: File[]) {
    return {
      files,
      getData: (type: string) => (type === "text/plain" ? text : ""),
    } as unknown as DataTransfer;
  }

  it("takes pasted pictures only when no text came with them", () => {
    const image = photo("clip.png");
    expect(pastedFiles(clipboard("", [image]))).toEqual([image]);
    expect(pastedFiles(clipboard("Đoạn văn từ Word", [image]))).toEqual([]);
    expect(pastedFiles(null)).toEqual([]);
  });
});
