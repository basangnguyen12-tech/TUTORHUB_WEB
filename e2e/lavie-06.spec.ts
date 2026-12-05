import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type BrowserContext,
  type Download,
  type Locator,
  type Page,
  type Route,
} from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { deflateSync } from "node:zlib";

// LAVIE-06B: the browser `run_python` tool loop and 🎨 AI pictures on the
// real Messages page (Vite dev server), against a deterministic fixture Core
// API that follows the LAVIE-06A contract: `tool.call` → the browser runs the
// round in the isolated Pyodide runner (real Pyodide, served by this app) →
// `POST …/runs/{assistant}/tool-results` → the answer continues; and
// `image_generation` runs streaming `image.started` / `image.completed`
// with the picture served through an inline or attachment capability. No
// provider, storage or shared infrastructure is touched.
const origin = "http://127.0.0.1:5173";
const tenantID = randomUUID();
const teacherID = randomUUID();
const now = () => new Date().toISOString();

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const SUPPORT_MESSAGE =
  "Mình có thể cùng bạn tìm hiểu chủ đề này theo cách an toàn. Bạn muốn học điều gì về chủ đề này?";
const SUGGESTION =
  "Gợi ý mô tả ảnh: một hình minh họa cho bài học. Chọn 🎨 Tạo ảnh để xác nhận.";
const ANALYSIS_PURPOSE = "Tính thống kê mô tả";
const csvText = "Họ tên,Điểm\nAn,9.5\nBình,8\nChi,7\n";

type Ratio = "1:1" | "16:9" | "9:16";
type Status = "complete" | "streaming" | "blocked";
type AttachmentKind = "text" | "spreadsheet" | "image" | "pdf" | "document";

interface StoredAttachment {
  id: string;
  clientID: string;
  displayName: string;
  kind: AttachmentKind;
  mediaType: string;
  size: number;
  checksum: string;
  status: "pending" | "ready" | "attached";
  version: number;
  bytes?: Buffer;
}

interface ToolExecution {
  round: number;
  call_id: string;
  tool_name: "run_python";
  code: string;
  purpose: string;
  status: "completed" | "error" | "timed_out";
  stdout_excerpt: string;
  stderr_excerpt: string;
  duration_ms: number;
}

interface GeneratedImage {
  image_id: string;
  aspect_ratio: Ratio;
  media_type: "image/png";
  width_px: number;
  height_px: number;
  size_bytes: number;
  sha256: string;
  ai_generated: true;
  message_offset: number;
}

interface StoredMessage {
  id: string;
  parent_message_id: string | null;
  role: "user" | "assistant";
  status: Status;
  mode: "solve";
  model_alias: "standard";
  content: string;
  created_at: string;
  feedback_rating: null;
  feedback_reason: null;
  reasoning_summary: null;
  attachmentIDs: string[];
  toolExecutions: ToolExecution[];
  image: GeneratedImage | null;
}

interface StoredThread {
  id: string;
  client_thread_id: string;
  title: string;
  current_leaf_message_id: string | null;
  last_message_at: string;
  created_at: string;
  version: number;
  messages: StoredMessage[];
}

interface Frame {
  event: string;
  data: unknown;
  delay: number;
}

interface RunPlan {
  status: number;
  retryAfter?: number;
  problem?: unknown;
  assistantID?: string;
  frames?: Frame[];
}

interface RecordedCall {
  method: string;
  path: string;
  query: string;
  body: unknown;
  csrf?: string;
}

interface ToolPost {
  assistantID: string;
  body: Record<string, unknown>;
  csrf?: string;
}

interface Pending {
  content: string;
  status: Status;
  tool?: { callID: string; code: string };
  image?: GeneratedImage;
}

function problemBody(status: number, code: string) {
  return { code, status, title: code, type: "about:blank" };
}

function sha256(bytes: Buffer | string) {
  return createHash("sha256").update(bytes).digest("hex");
}

function utf8Length(text: string) {
  return Buffer.byteLength(text, "utf8");
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Buffer) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** A real RGB PNG (a soft gradient) of the requested size. */
function png(width: number, height: number, tint: number) {
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 3 + 1);
    for (let x = 0; x < width; x += 1) {
      raw[row + 1 + x * 3] = 40 + Math.round((x / width) * 140);
      raw[row + 2 + x * 3] = 120 + Math.round((y / height) * 110);
      raw[row + 3 + x * 3] = tint;
    }
  }
  return Buffer.concat([
    PNG_SIGNATURE,
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const sizes: Record<Ratio, [number, number]> = {
  "1:1": [256, 256],
  "16:9": [320, 180],
  "9:16": [180, 320],
};

class Lavie06Fixture {
  threads = new Map<string, StoredThread>();
  attachments = new Map<string, StoredAttachment>();
  pictures = new Map<string, Buffer>();
  capabilityDispositions: string[] = [];
  calls: RecordedCall[] = [];
  runs: Record<string, unknown>[] = [];
  toolPosts: ToolPost[] = [];
  pending = new Map<string, Pending>();
  toolWaiters = new Map<string, (frames: Frame[]) => void>();
  imagesUsed = 1;
  imagesLimit = 5;
  /** The server refuses the next 🎨 request before the stream starts. */
  imageQuota429 = false;
  imageDelay = 1_500;
  resetAt = new Date(Date.now() + 3 * 3_600_000).toISOString();

  usage() {
    return {
      runs: { used: 1, limit: 50 },
      deep_runs: { used: 0, limit: 5 },
      voice_seconds: { used: 0, limit: 600 },
      images_out: { used: this.imagesUsed, limit: this.imagesLimit },
      reset_at: this.resetAt,
    };
  }

  attachmentView(item: StoredAttachment) {
    return {
      id: item.id,
      display_name: item.displayName,
      kind: item.kind,
      media_type: item.mediaType,
      size_bytes: item.size,
      status: item.status,
      version: item.version,
    };
  }

  project(thread: StoredThread, message: StoredMessage) {
    const { attachmentIDs, toolExecutions, image, ...rest } = message;
    const attachments = attachmentIDs
      .map((id) => this.attachments.get(id))
      .filter((item): item is StoredAttachment => item !== undefined)
      .map((item) => this.attachmentView(item));
    return {
      ...rest,
      sibling_ids: thread.messages
        .filter((item) => item.parent_message_id === message.parent_message_id)
        .map((item) => item.id),
      ...(attachments.length > 0 ? { attachments } : {}),
      ...(toolExecutions.length > 0 ? { tool_executions: toolExecutions } : {}),
      ...(image ? { generated_images: [image] } : {}),
    };
  }

  threadView(thread: StoredThread) {
    return {
      id: thread.id,
      title: thread.title,
      title_source: "auto",
      default_mode: "solve",
      pinned_at: null,
      current_leaf_message_id: thread.current_leaf_message_id,
      last_message_at: thread.last_message_at,
      created_at: thread.created_at,
      updated_at: thread.last_message_at,
      version: thread.version,
    };
  }

  detail(thread: StoredThread) {
    const chain: StoredMessage[] = [];
    let current = thread.messages.find(
      (item) => item.id === thread.current_leaf_message_id,
    );
    while (current) {
      chain.unshift(current);
      const parent = current.parent_message_id;
      current = thread.messages.find((item) => item.id === parent);
    }
    return {
      thread: this.threadView(thread),
      messages: chain.map((item) => this.project(thread, item)),
    };
  }

  message(
    partial: Pick<StoredMessage, "role" | "content" | "parent_message_id"> &
      Partial<StoredMessage>,
  ): StoredMessage {
    return {
      id: randomUUID(),
      status: "complete",
      mode: "solve",
      model_alias: "standard",
      created_at: now(),
      feedback_rating: null,
      feedback_reason: null,
      reasoning_summary: null,
      attachmentIDs: [],
      toolExecutions: [],
      image: null,
      ...partial,
    };
  }

  byName(name: string) {
    return [...this.attachments.values()].find(
      (item) => item.displayName === name,
    );
  }

  bodies(suffix: string) {
    return this.calls.filter(
      (call) => call.method === "POST" && call.path.endsWith(suffix),
    );
  }

  // --- attachments -------------------------------------------------------

  intent(body: Record<string, unknown>) {
    const clientID = String(body.client_attachment_id);
    let item = [...this.attachments.values()].find(
      (entry) => entry.clientID === clientID,
    );
    if (!item) {
      item = {
        id: randomUUID(),
        clientID,
        displayName: String(body.display_name),
        kind: body.kind as AttachmentKind,
        mediaType: String(body.declared_media_type),
        size: Number(body.expected_size_bytes),
        checksum: String(body.checksum_sha256),
        status: "pending",
        version: 1,
      };
      this.attachments.set(item.id, item);
    }
    return {
      status: 201,
      data: {
        attachment: this.attachmentView(item),
        upload: {
          url: `/api/v1/tenants/${tenantID}/lavie/attachments/${item.id}/upload-bytes`,
          method: "PUT",
          content_length_bytes: item.size,
          required_headers: { "Content-Type": item.mediaType },
          expires_at: new Date(Date.now() + 9e5).toISOString(),
        },
      },
    };
  }

  upload(pathname: string, base64: string) {
    const match = /\/lavie\/attachments\/([^/]+)\/upload-bytes$/.exec(pathname);
    const item = this.attachments.get(match?.[1] ?? "");
    if (!item || item.status !== "pending")
      return { status: 404, problem: problemBody(404, "not_found") };
    const bytes = Buffer.from(base64, "base64");
    if (bytes.length !== item.size || sha256(bytes) !== item.checksum)
      return { status: 422, problem: problemBody(422, "checksum_mismatch") };
    item.bytes = bytes;
    return { status: 204 };
  }

  finalize(id: string, body: Record<string, unknown>) {
    const item = this.attachments.get(id);
    if (!item) return { status: 404, data: problemBody(404, "not_found") };
    if (Number(body.expected_version) !== item.version)
      return { status: 409, data: problemBody(409, "version_conflict") };
    if (!item.bytes)
      return { status: 409, data: problemBody(409, "upload_missing") };
    item.status = "ready";
    item.version += 1;
    return { status: 200, data: this.attachmentView(item) };
  }

  // --- runs ----------------------------------------------------------------

  /** The aliases the server gives the question's data files (run_sources.go). */
  dataFiles(ids: string[]) {
    const names: string[] = [];
    for (const id of ids) {
      const file = this.attachments.get(id);
      if (!file) continue;
      let extension = "txt";
      if (file.kind === "spreadsheet") extension = "xlsx";
      else if (file.mediaType === "text/csv") extension = "csv";
      else if (file.mediaType === "application/json") extension = "json";
      else if (file.kind !== "text") continue;
      names.push(`data-${names.length + 1}.${extension}`);
    }
    return names;
  }

  run(body: Record<string, unknown>): RunPlan {
    this.runs.push(body);
    const action = String(body.action ?? "send");
    const picture = body.image_generation as
      { aspect_ratio?: Ratio } | undefined;
    if (
      picture &&
      (this.imageQuota429 || this.imagesUsed >= this.imagesLimit)
    ) {
      this.imageQuota429 = false;
      this.imagesUsed = this.imagesLimit;
      return {
        status: 429,
        retryAfter: Math.max(
          1,
          Math.ceil((Date.parse(this.resetAt) - Date.now()) / 1000),
        ),
        problem: problemBody(429, "quota_exceeded"),
      };
    }

    let thread: StoredThread | undefined;
    let created = false;
    if (typeof body.thread_id === "string") {
      thread = this.threads.get(body.thread_id);
    } else if (typeof body.client_thread_id === "string") {
      thread = [...this.threads.values()].find(
        (item) => item.client_thread_id === body.client_thread_id,
      );
      if (!thread) {
        created = true;
        thread = {
          id: randomUUID(),
          client_thread_id: body.client_thread_id,
          title: "",
          current_leaf_message_id: null,
          last_message_at: now(),
          created_at: now(),
          version: 1,
          messages: [],
        };
        this.threads.set(thread.id, thread);
      }
    }
    if (!thread) return { status: 404, problem: problemBody(404, "not_found") };

    let user: StoredMessage | undefined;
    if (action === "regenerate") {
      const old = thread.messages.find(
        (item) => item.id === body.parent_message_id,
      );
      user = thread.messages.find((item) => item.id === old?.parent_message_id);
      if (!old || old.role !== "assistant" || !user)
        return { status: 422, problem: problemBody(422, "validation_error") };
    } else {
      const ids = Array.isArray(body.attachment_ids)
        ? body.attachment_ids.map(String)
        : [];
      for (const id of ids) {
        const item = this.attachments.get(id);
        if (!item || item.status !== "ready")
          return { status: 422, problem: problemBody(422, "validation_error") };
        item.status = "attached";
      }
      user = this.message({
        role: "user",
        content: String(body.text ?? ""),
        parent_message_id: thread.current_leaf_message_id,
        attachmentIDs: ids,
      });
      thread.messages.push(user);
    }
    const assistant = this.message({
      role: "assistant",
      content: "",
      parent_message_id: user.id,
      status: "streaming",
    });
    thread.messages.push(assistant);
    thread.current_leaf_message_id = assistant.id;
    thread.last_message_at = now();
    thread.version += 1;
    if (created) thread.title = "Học cùng Lavie";

    const frames: Frame[] = [
      {
        event: "run.started",
        data: {
          run_id: randomUUID(),
          thread_id: thread.id,
          thread_created: created,
          assistant_message_id: assistant.id,
          mode: "solve",
          model_alias: "standard",
          user_message: this.project(thread, user),
        },
        delay: 30,
      },
    ];
    const question = user.content;
    const command = question.split(/\s/)[0] ?? "";
    const tools = Array.isArray(body.client_tools) ? body.client_tools : [];

    if (picture) {
      const ratio = picture.aspect_ratio ?? "1:1";
      if (question.includes("#unsafe-image")) {
        // Blocked by the prompt check, before any picture is reserved.
        frames.push({
          event: "text.delta",
          data: { seq: 0, text: SUPPORT_MESSAGE },
          delay: 900,
        });
        frames.push({ event: "run.completed", data: null, delay: 0 });
        this.pending.set(assistant.id, {
          content: SUPPORT_MESSAGE,
          status: "blocked",
        });
        // The first frames are held back so the placeholder can be seen.
        frames[0]!.delay = 900;
        return { status: 200, assistantID: assistant.id, frames };
      }
      this.imagesUsed += 1;
      const [width, height] = sizes[ratio];
      const imageID = randomUUID();
      const bytes = png(width, height, 90 + this.pictures.size * 50);
      this.pictures.set(imageID, bytes);
      const reference = `\n[[image:${imageID}]]\n`;
      const image: GeneratedImage = {
        image_id: imageID,
        aspect_ratio: ratio,
        media_type: "image/png",
        width_px: width,
        height_px: height,
        size_bytes: bytes.length,
        sha256: sha256(bytes),
        ai_generated: true,
        message_offset: 0,
      };
      frames.push({
        event: "image.started",
        data: { image_id: imageID, aspect_ratio: ratio },
        delay: this.imageDelay,
      });
      const { message_offset: _offset, ...completed } = image;
      void _offset;
      frames.push({ event: "image.completed", data: completed, delay: 20 });
      frames.push({
        event: "text.delta",
        data: { seq: 0, text: reference },
        delay: 20,
      });
      frames.push({ event: "run.completed", data: null, delay: 0 });
      this.pending.set(assistant.id, {
        content: reference,
        image,
        status: "complete",
      });
      return { status: 200, assistantID: assistant.id, frames };
    }

    if (command === "#analyze" && tools.includes("run_python")) {
      const files = this.dataFiles(user.attachmentIDs);
      const code = files[0]?.endsWith(".csv")
        ? `import csv\nwith open('/data/${files[0]}', newline='') as f:\n    rows = csv.reader(f)\n    print(sum(1 for row in rows) - 1)`
        : "from statistics import mean\nprint(mean([2, 4, 6]))";
      const callID = "call_analysis_1";
      frames.push({
        event: "tool.call",
        data: {
          round: 1,
          call_id: callID,
          name: "run_python",
          input: { code, purpose: ANALYSIS_PURPOSE },
        },
        delay: 0,
      });
      // The stream waits here for the browser's result (`__lavieTool`).
      frames.push({ event: "__tool", data: null, delay: 0 });
      this.pending.set(assistant.id, {
        content: "",
        status: "complete",
        tool: { callID, code },
      });
      return { status: 200, assistantID: assistant.id, frames };
    }

    const reply =
      command === "#image" ? SUGGESTION : "Mình có thể giúp gì thêm không?";
    frames.push({
      event: "text.delta",
      data: { seq: 0, text: reply },
      delay: 20,
    });
    frames.push({ event: "run.completed", data: null, delay: 0 });
    this.pending.set(assistant.id, { content: reply, status: "complete" });
    return { status: 200, assistantID: assistant.id, frames };
  }

  /** The browser's tool result arrived: the answer continues from it. */
  toolResult(assistantID: string, body: Record<string, unknown>) {
    const pending = this.pending.get(assistantID);
    if (!pending?.tool || body.call_id !== pending.tool.callID) return 404;
    const stdout = typeof body.stdout === "string" ? body.stdout : "";
    const stderr = typeof body.stderr === "string" ? body.stderr : "";
    const status = body.status as ToolExecution["status"];
    const value = stdout.trim();
    pending.content =
      status === "completed"
        ? `| Chỉ số | Giá trị |\n|---|---|\n| Số học sinh | ${value} |\n\nBảng điểm có ${value} học sinh.`
        : "Chương trình chưa hoàn tất phép tính.";
    const message = this.findMessage(assistantID);
    if (message)
      message.toolExecutions = [
        {
          round: 1,
          call_id: pending.tool.callID,
          tool_name: "run_python",
          code: pending.tool.code,
          purpose: ANALYSIS_PURPOSE,
          status,
          stdout_excerpt: stdout,
          stderr_excerpt: stderr,
          duration_ms: Number(body.duration_ms ?? 0),
        },
      ];
    const resume = this.toolWaiters.get(assistantID);
    this.toolWaiters.delete(assistantID);
    resume?.([
      {
        event: "text.delta",
        data: { seq: 0, text: pending.content },
        delay: 20,
      },
      { event: "run.completed", data: null, delay: 0 },
    ]);
    return 204;
  }

  waitForTool(assistantID: string) {
    return new Promise<Frame[]>((resolve) => {
      this.toolWaiters.set(assistantID, resolve);
    });
  }

  findMessage(id: string) {
    for (const thread of this.threads.values()) {
      const message = thread.messages.find((item) => item.id === id);
      if (message) return message;
    }
    return undefined;
  }

  /** The shim reached run.completed: save the answer. */
  finish(assistantID: string) {
    const pending = this.pending.get(assistantID);
    const thread = [...this.threads.values()].find((item) =>
      item.messages.some((message) => message.id === assistantID),
    );
    const message = this.findMessage(assistantID);
    if (!pending || !thread || !message) return null;
    message.content = pending.content;
    message.status = pending.status;
    message.image = pending.image ?? null;
    thread.version += 1;
    return {
      status: pending.status,
      finish_reason: pending.status === "blocked" ? "content_filter" : "stop",
      usage: {
        input_tokens: 120,
        cached_input_tokens: 0,
        output_tokens: 80,
        reasoning_tokens: 0,
        cost_micros_usd: 90,
      },
      assistant_message: this.project(thread, message),
    };
  }

  /** A settled 🎨 turn in history, for the phone layout. */
  seedPictureThread(ratio: Ratio) {
    const thread: StoredThread = {
      id: randomUUID(),
      client_thread_id: randomUUID(),
      title: "Sơ đồ quang hợp",
      current_leaf_message_id: null,
      last_message_at: now(),
      created_at: now(),
      version: 1,
      messages: [],
    };
    this.threads.set(thread.id, thread);
    const user = this.message({
      role: "user",
      content: "Vẽ sơ đồ quang hợp",
      parent_message_id: null,
    });
    const [width, height] = sizes[ratio];
    const imageID = randomUUID();
    const bytes = png(width, height, 200);
    this.pictures.set(imageID, bytes);
    const before = "Đây là sơ đồ quang hợp 🌿:";
    const assistant = this.message({
      role: "assistant",
      content: `${before}\n[[image:${imageID}]]\nLá cây hấp thụ ánh sáng.`,
      parent_message_id: user.id,
      image: {
        image_id: imageID,
        aspect_ratio: ratio,
        media_type: "image/png",
        width_px: width,
        height_px: height,
        size_bytes: bytes.length,
        sha256: sha256(bytes),
        ai_generated: true,
        message_offset: utf8Length(before),
      },
    });
    thread.messages.push(user, assistant);
    thread.current_leaf_message_id = assistant.id;
    return { imageID, thread };
  }
}

function capabilities(images: boolean) {
  const on = { configured_enabled: true, enabled: true };
  return {
    tenant_id: tenantID,
    version: 0,
    can_manage_overrides: false,
    features: {
      conversations: on,
      file_uploads: on,
      lavie_ai: on,
      lavie_student_full_solutions: on,
      lavie_image_generation: { configured_enabled: images, enabled: images },
    },
    operations: {
      create_conversation: { available: true, reason: "available" },
    },
    quotas: {},
  };
}

async function serveApi(page: Page, fixture: Lavie06Fixture) {
  await page.route("**/api/v1/**", async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.split("/api/v1/").pop() ?? "";
    const method = request.method();
    const csrf = request.headers()["x-csrf-token"];
    let body: unknown = null;
    if (
      method !== "GET" &&
      (request.headers()["content-type"] ?? "").startsWith("application/json")
    ) {
      try {
        body = request.postDataJSON() as unknown;
      } catch {
        body = null;
      }
    }
    fixture.calls.push({ body, csrf, method, path, query: url.search });
    const json = (data: unknown, status = 200) =>
      route.fulfill({
        body: JSON.stringify(data),
        contentType:
          status >= 400 ? "application/problem+json" : "application/json",
        headers: { "cache-control": "no-store" },
        status,
      });
    const problem = (status: number, code: string) =>
      json(problemBody(status, code), status);
    if (path === "auth/csrf") return json({ csrf_token: "fixture" });
    if (method !== "GET" && csrf !== "fixture") return problem(403, "csrf");
    if (path === `tenants/${tenantID}/capabilities`)
      return json(capabilities(true));
    if (path === "conversations" && method === "GET")
      return json({ items: [], next_cursor: null });
    const lavie = path.startsWith(`tenants/${tenantID}/lavie/`)
      ? path.slice(`tenants/${tenantID}/lavie/`.length)
      : null;
    if (lavie === null)
      return method === "GET" ? json({ items: [] }) : problem(404, "not_found");
    const input = (body ?? {}) as Record<string, unknown>;

    if (lavie === "usage") return json(fixture.usage());
    if (lavie === "classes") return json({ items: [] });
    if (lavie === "attachments/intents" && method === "POST") {
      const result = fixture.intent(input);
      return json(result.data, result.status);
    }
    const attachment =
      /^attachments\/([^/]+)\/(finalize|download-capability|content)$/.exec(
        lavie,
      );
    if (attachment) {
      const id = attachment[1] ?? "";
      if (attachment[2] === "finalize" && method === "POST") {
        const result = fixture.finalize(id, input);
        return json(result.data, result.status);
      }
      const item = fixture.attachments.get(id);
      if (!item?.bytes) return problem(404, "not_found");
      if (attachment[2] === "download-capability")
        return json({
          url: `/api/v1/tenants/${tenantID}/lavie/attachments/${id}/content`,
          method: "GET",
          expires_at: new Date(Date.now() + 3e5).toISOString(),
        });
      return route.fulfill({
        body: item.bytes,
        contentType: item.mediaType,
        headers: { "cache-control": "no-store" },
        status: 200,
      });
    }
    const tool = /^runs\/([^/]+)\/tool-results$/.exec(lavie);
    if (tool && method === "POST") {
      const assistantID = tool[1] ?? "";
      fixture.toolPosts.push({ assistantID, body: input, csrf });
      const status = fixture.toolResult(assistantID, input);
      return status === 204
        ? route.fulfill({ status: 204 })
        : problem(status, "not_found");
    }
    const picture = /^images\/([^/]+)\/(download-capability|content)$/.exec(
      lavie,
    );
    if (picture && method === "GET") {
      const imageID = picture[1] ?? "";
      const bytes = fixture.pictures.get(imageID);
      if (!bytes) return problem(404, "not_found");
      if (picture[2] === "download-capability") {
        const disposition = url.searchParams.get("disposition") ?? "";
        fixture.capabilityDispositions.push(disposition);
        return json({
          url: `/api/v1/tenants/${tenantID}/lavie/images/${imageID}/content?cap=${randomUUID()}`,
          method: "GET",
          expires_at: new Date(Date.now() + 12e4).toISOString(),
        });
      }
      if (!url.searchParams.get("cap")) return problem(401, "unauthorized");
      return route.fulfill({
        body: bytes,
        contentType: "image/png",
        headers: {
          "cache-control": "private, no-store",
          "content-length": String(bytes.length),
          "x-content-type-options": "nosniff",
        },
        status: 200,
      });
    }
    if (lavie === "threads" && method === "GET")
      return json({
        items: [...fixture.threads.values()]
          .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at))
          .map((thread) => fixture.threadView(thread)),
        next_cursor: null,
      });
    const threadMatch = /^threads\/([^/]+)$/.exec(lavie);
    if (threadMatch && method === "GET") {
      const thread = fixture.threads.get(threadMatch[1] ?? "");
      return thread ? json(fixture.detail(thread)) : problem(404, "not_found");
    }
    if (/^threads\/[^/]+\/artifacts$/.test(lavie)) return json({ items: [] });
    if (/^runs\/[^/]+\/cancel$/.test(lavie) && method === "POST")
      return route.fulfill({ status: 204 });
    return method === "GET" ? json({ items: [] }) : problem(404, "not_found");
  });
}

/** What the in-page probe records about the Python runner. */
interface RunnerProbe {
  frames: {
    sandbox: string | null;
    referrerPolicy: string | null;
    title: string | null;
    connectNone: boolean;
    sameOrigin: boolean;
  }[];
  runs: { keys: string[]; files: string[]; text: string }[];
}

/**
 * In-page stand-ins for the SSE body of POST …/lavie/runs (the stream pauses
 * at `__tool` until the fixture has the browser's tool result) and for the
 * PUT …/upload-bytes (whose Blob body the fixture checks byte for byte),
 * plus a probe of the runner frames and of the run messages they receive.
 */
function installShim() {
  if (window !== window.top) return;
  type Plan = {
    status: number;
    retryAfter?: number;
    problem?: unknown;
    assistantID?: string;
    frames?: { event: string; data: unknown; delay: number }[];
  };
  const bridge = window as unknown as {
    __lavieRun: (body: string, csrf: string | null) => Promise<Plan>;
    __lavieFinish: (assistantID: string) => Promise<unknown>;
    __lavieTool: (assistantID: string) => Promise<Plan["frames"]>;
    __lavieUpload: (
      pathname: string,
      base64: string,
      csrf: string | null,
    ) => Promise<{ status: number; problem?: unknown }>;
    __lavieRunner: RunnerProbe;
  };

  const probe: RunnerProbe = { frames: [], runs: [] };
  bridge.__lavieRunner = probe;
  new MutationObserver((records) => {
    for (const record of records)
      for (const node of record.addedNodes) {
        if (!(node instanceof HTMLElement)) continue;
        const frames =
          node instanceof HTMLIFrameElement
            ? [node]
            : [...node.querySelectorAll("iframe")];
        for (const frame of frames) {
          if (!frame.closest(".lavie-tool-sandbox")) continue;
          probe.frames.push({
            sandbox: frame.getAttribute("sandbox"),
            referrerPolicy: frame.getAttribute("referrerpolicy"),
            title: frame.getAttribute("title"),
            connectNone: frame.srcdoc.includes("connect-src 'none'"),
            sameOrigin: (frame.getAttribute("sandbox") ?? "").includes(
              "allow-same-origin",
            ),
          });
        }
      }
  }).observe(document, { childList: true, subtree: true });
  const post = MessagePort.prototype.postMessage as (
    this: MessagePort,
    message: unknown,
    options?: StructuredSerializeOptions,
  ) => void;
  MessagePort.prototype.postMessage = function (
    this: MessagePort,
    message: unknown,
    options?: StructuredSerializeOptions,
  ) {
    if (
      message &&
      typeof message === "object" &&
      (message as { type?: unknown }).type === "run"
    ) {
      const run = message as Record<string, unknown>;
      const files = Array.isArray(run.files)
        ? (run.files as { name?: unknown }[]).map((file) => String(file.name))
        : [];
      probe.runs.push({
        keys: Object.keys(run).sort(),
        files,
        text: JSON.stringify({ ...run, files: undefined, runtime: undefined }),
      });
    }
    post.call(this, message, options);
  } as typeof MessagePort.prototype.postMessage;

  const original = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init);
    const url = new URL(request.url);
    if (
      request.method === "PUT" &&
      /\/lavie\/attachments\/[^/]+\/upload-bytes$/.test(url.pathname)
    ) {
      const bytes = new Uint8Array(await request.clone().arrayBuffer());
      let binary = "";
      for (let index = 0; index < bytes.length; index += 0x8000)
        binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
      const result = await bridge.__lavieUpload(
        url.pathname,
        btoa(binary),
        request.headers.get("X-CSRF-Token"),
      );
      return result.status === 204
        ? new Response(null, { status: 204 })
        : new Response(JSON.stringify(result.problem), {
            status: result.status,
            headers: { "Content-Type": "application/problem+json" },
          });
    }
    if (request.method !== "POST" || !/\/lavie\/runs$/.test(url.pathname)) {
      return original(input, init);
    }
    const plan = await bridge.__lavieRun(
      await request.clone().text(),
      request.headers.get("X-CSRF-Token"),
    );
    if (plan.status !== 200 || !plan.frames || !plan.assistantID) {
      const headers: Record<string, string> = {
        "Content-Type": "application/problem+json",
      };
      if (plan.retryAfter) headers["Retry-After"] = String(plan.retryAfter);
      return new Response(JSON.stringify(plan.problem), {
        status: plan.status,
        headers,
      });
    }
    const assistantID = plan.assistantID;
    const frames = [...plan.frames];
    const encoder = new TextEncoder();
    let timer = 0;
    let finished = false;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        let index = 0;
        const step = async () => {
          const frame = frames[index++];
          if (!frame || finished) return;
          if (frame.event === "__tool") {
            const more = (await bridge.__lavieTool(assistantID)) ?? [];
            frames.splice(index, 0, ...more);
            void step();
            return;
          }
          let data = frame.data;
          if (frame.event === "run.completed" && data === null) {
            data = await bridge.__lavieFinish(assistantID);
          }
          if (finished) return;
          controller.enqueue(
            encoder.encode(
              `event: ${frame.event}\ndata: ${JSON.stringify(data)}\n\n`,
            ),
          );
          if (frame.event === "run.completed") {
            finished = true;
            controller.close();
            return;
          }
          timer = window.setTimeout(() => void step(), frame.delay);
        };
        request.signal.addEventListener("abort", () => {
          if (finished) return;
          finished = true;
          window.clearTimeout(timer);
          try {
            controller.error(new DOMException("Aborted", "AbortError"));
          } catch {
            // Already closed.
          }
        });
        // `run.started` waits for its own delay, like a real first byte.
        timer = window.setTimeout(() => void step(), frames[0]?.delay ?? 0);
      },
    });
    return new Response(stream, {
      status: 200,
      headers: { "Content-Type": "text/event-stream" },
    });
  };
}

async function openMessages(
  context: BrowserContext,
  fixture: Lavie06Fixture,
  start = "/app/messages",
) {
  const page = await context.newPage();
  await page.routeWebSocket("ws://127.0.0.1:5173/**", () => {});
  await page.exposeFunction(
    "__lavieRun",
    (body: string, csrf: string | null) =>
      csrf === "fixture"
        ? fixture.run(JSON.parse(body) as Record<string, unknown>)
        : { status: 403, problem: problemBody(403, "csrf") },
  );
  await page.exposeFunction("__lavieFinish", (assistantID: string) =>
    fixture.finish(assistantID),
  );
  await page.exposeFunction("__lavieTool", (assistantID: string) =>
    fixture.waitForTool(assistantID),
  );
  await page.exposeFunction(
    "__lavieUpload",
    (pathname: string, base64: string, csrf: string | null) =>
      csrf === "fixture"
        ? fixture.upload(pathname, base64)
        : { status: 403, problem: problemBody(403, "csrf") },
  );
  await page.addInitScript(installShim);
  await serveApi(page, fixture);
  await page.route(
    (url) => url.pathname.startsWith("/app/messages"),
    async (route) => {
      if (!route.request().isNavigationRequest()) return route.fallback();
      const source = await (
        await page.request.get(origin + "/src/pages/ConversationsPage.tsx")
      ).text();
      const dep = (suffix: string) => {
        for (const match of source.matchAll(/from\s+"([^"]+)"/g)) {
          const url = match[1] ?? "";
          if (url.split("?")[0]?.endsWith("/" + suffix))
            return JSON.stringify(url);
        }
        throw new Error("Vite dependency is missing: " + suffix);
      };
      const data = JSON.stringify({
        session: {
          user: {
            id: teacherID,
            email: "minh.anh@example.test",
            display_name: "Minh Anh",
            locale: "vi",
            timezone: "Asia/Ho_Chi_Minh",
          },
          active_tenant: {
            id: tenantID,
            slug: "tutorhub-e2e",
            name: "TutorHub E2E",
            role: "teacher",
            is_active: true,
            status: "active",
            version: 1,
          },
          memberships: [],
          permissions: ["tenant.view"],
        },
      });
      const bootstrap = [
        'import Refresh from "/@react-refresh"; Refresh.injectIntoGlobalHook(window); window.$RefreshReg$ = () => {}; window.$RefreshSig$ = () => t => t; window.__vite_plugin_react_preamble_installed__ = true;',
        "const React=(await import(" + dep("react.js") + ")).default;",
        "const router=await import(" + dep("react-router.js") + ");",
        "const query=await import(" + dep("@tanstack_react-query.js") + ");",
        "const {I18nProvider}=await import(" + dep("i18n.tsx") + ");",
        "const {SessionProvider}=await import(" + dep("session.tsx") + ");",
        'const {ConversationsPage}=await import("/src/pages/ConversationsPage.tsx");',
        'const {createRoot}=(await import("/@id/react-dom/client")).default;',
        'await Promise.all([import("/src/styles.css"),import("/@id/@tutorhub/design-tokens/tokens.css"),import("/@id/@tutorhub/ui/styles.css")]);',
        "const data=" + data + "; const h=React.createElement;",
        'document.documentElement.lang="vi";',
        'const page=h(ConversationsPage); const routes=h(router.Routes,null,h(router.Route,{path:"/app/messages",element:page}),h(router.Route,{path:"/app/messages/lavie",element:page}),h(router.Route,{path:"/app/messages/lavie/:threadId",element:page}),h(router.Route,{path:"/app/messages/:conversationId",element:page}));',
        // AppShell stand-in: at ≤ 680px the real `.app-topbar` is 70px tall,
        // exactly the `--msg-offset` the Messages page leaves for it.
        'createRoot(document.getElementById("root")).render(h(query.QueryClientProvider,{client:new query.QueryClient({defaultOptions:{queries:{retry:false}}})},h(I18nProvider,{initialLanguage:"vi"},h(SessionProvider,{mode:{kind:"static",currentUser:data.session}},h(router.BrowserRouter,null,h("div",{className:"e2e-shell"},h("div",{className:"e2e-shell__topbar","aria-hidden":"true"}),h("main",{className:"e2e-shell__main"},routes)))))));',
      ].join("\n");
      await route.fulfill({
        contentType: "text/html",
        body:
          '<!doctype html><html lang="vi"><head><title>Tin nhắn</title><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>.e2e-shell{display:flex;height:100dvh;flex-direction:column;background:#fff}.e2e-shell__topbar{display:none}.e2e-shell__main{display:flex;min-height:0;flex:1 1 auto}@media (max-width:680px){.e2e-shell__topbar{display:block;flex:0 0 70px;border-bottom:1px solid #e5e7eb}}</style></head><body style="margin:0"><div id="root"></div><script type="module">' +
          bootstrap +
          "</script></body></html>",
      });
    },
  );
  await page.goto(origin + start);
  return page;
}

async function expectNoSeriousAxeViolations(page: Page, label: string) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => {
          const timing = animation.effect?.getComputedTiming();
          return (
            timing !== undefined &&
            typeof timing.endTime === "number" &&
            Number.isFinite(timing.endTime)
          );
        })
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  );
  const report = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    // Radix menus and dialogs aria-hide the page while they own focus.
    .disableRules(["aria-hidden-focus"])
    .analyze();
  expect(
    report.violations
      .filter(
        (violation) =>
          violation.impact === "serious" || violation.impact === "critical",
      )
      .map(
        (violation) =>
          `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`,
      ),
    label,
  ).toEqual([]);
}

/** Evidence screenshots only when LAVIE_EVIDENCE_DIR is set. */
async function evidence(page: Page, name: string) {
  const directory = process.env.LAVIE_EVIDENCE_DIR?.trim();
  if (!directory) return;
  mkdirSync(directory, { recursive: true });
  await page.screenshot({ path: path.resolve(directory, `${name}.png`) });
}

function composer(page: Page) {
  return page.getByRole("textbox", { name: "Nhắn cho Lavie" });
}

function liveStatus(page: Page) {
  return page.locator('.lavie-chat__body > [aria-live="polite"]');
}

function imageToggle(page: Page) {
  return page.getByRole("button", { name: "Tạo ảnh minh họa bằng AI" });
}

function chip(page: Page) {
  return page.locator(".lavie-image-mode__label");
}

function ratio(page: Page, name: string) {
  return page
    .getByRole("radiogroup", { name: "Tỉ lệ ảnh" })
    .getByRole("radio", { name });
}

function picture(page: Page, imageID: string) {
  return page.locator(`figure.lavie-gen-image[data-image-id="${imageID}"]`);
}

async function openLavie(page: Page) {
  await page.getByRole("link", { name: /Lavie AI/ }).click();
  await expect(
    page.getByText(/Chào buổi (sáng|chiều|tối), Minh Anh/),
  ).toBeVisible();
}

async function ask(page: Page, text: string) {
  await composer(page).fill(text);
  await composer(page).press("Enter");
}

async function answered(page: Page) {
  await expect(liveStatus(page)).toHaveText("Lavie đã trả lời xong");
}

async function chooseFiles(
  trigger: Locator,
  payloads: { name: string; mimeType: string; buffer: Buffer }[],
) {
  const [chooser] = await Promise.all([
    trigger.page().waitForEvent("filechooser"),
    trigger.click(),
  ]);
  await chooser.setFiles(payloads);
}

function savedBytes(download: Download) {
  return download.path().then((file) => readFileSync(file));
}

/** The 🎨 turn the fixture answered last. */
function lastPicture(fixture: Lavie06Fixture) {
  const id = [...fixture.pictures.keys()].at(-1);
  if (!id) throw new Error("no picture yet");
  return id;
}

test.skip(
  process.env.E2E_MODE?.trim() === "staging",
  "The Lavie fixture harness runs only against the local Vite server.",
);

test.describe("LAVIE-06 Python tool and AI pictures", () => {
  let context: BrowserContext;

  test.beforeEach(async ({ browser }) => {
    context = await browser.newContext({
      acceptDownloads: true,
      locale: "vi-VN",
      reducedMotion: "reduce",
      timezoneId: "Asia/Ho_Chi_Minh",
      viewport: { width: 1440, height: 900 },
    });
  });

  test.afterEach(async () => {
    await context.close();
  });

  test("CSV + #analyze runs real Pyodide on /data/data-1.csv, posts one result; a reload only shows the saved round", async () => {
    test.setTimeout(240_000);
    const fixture = new Lavie06Fixture();
    const page = await openMessages(context, fixture);
    await openLavie(page);

    await chooseFiles(page.getByRole("button", { name: "Đính kèm tệp" }), [
      {
        name: "diem-lop-9A.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(csvText, "utf8"),
      },
    ]);
    await expect(
      page.locator(
        '.lavie-composer .lavie-tray li.lavie-file[data-status="ready"]',
      ),
    ).toHaveCount(1);
    const csv = fixture.byName("diem-lop-9A.csv");
    expect(csv?.kind).toBe("text");

    await ask(page, "#analyze Hãy thống kê dữ liệu");
    const card = page.locator("details.lavie-tool").first();
    await expect(card.locator(".lavie-tool__title")).toHaveText(
      "Đang phân tích dữ liệu bằng Python…",
    );
    await expect(card).toContainText("Lượt 1/3");
    await expect(card.locator(".lavie-tool__purpose-live")).toHaveText(
      ANALYSIS_PURPOSE,
    );
    // Shown while the card is still shut.
    await expect(card.locator(".lavie-tool__purpose-live")).toBeVisible();
    await evidence(page, "01-python-running");

    const run = fixture.runs[0]!;
    expect(run.client_tools).toEqual(["run_python"]);
    expect(run).not.toHaveProperty("image_generation");
    expect(run.attachment_ids).toEqual([csv?.id]);

    await answered(page);
    await expect(card.locator(".lavie-tool__title")).toHaveText(
      "Đã phân tích dữ liệu bằng Python",
      { timeout: 60_000 },
    );
    await expect(page.getByText("Bảng điểm có 3 học sinh.")).toBeVisible();

    // One result, the five contract keys only, the CSRF header and no
    // file name; the runner frame was opaque and offline.
    expect(fixture.toolPosts).toHaveLength(1);
    const posted = fixture.toolPosts[0]!;
    expect(posted.csrf).toBe("fixture");
    expect(Object.keys(posted.body).sort()).toEqual([
      "call_id",
      "duration_ms",
      "status",
      "stderr",
      "stdout",
    ]);
    expect(posted.body).toMatchObject({
      call_id: "call_analysis_1",
      status: "completed",
      stdout: "3\n",
    });
    expect(JSON.stringify(posted.body)).not.toContain("diem-lop");
    const runner = await page.evaluate(
      () => (window as unknown as { __lavieRunner: RunnerProbe }).__lavieRunner,
    );
    expect(runner.frames.length).toBeGreaterThan(0);
    for (const frame of runner.frames) {
      expect(frame.sandbox).toBe("allow-scripts");
      expect(frame.sameOrigin).toBe(false);
      expect(frame.connectNone).toBe(true);
      expect(frame.referrerPolicy).toBe("no-referrer");
    }
    expect(runner.runs).toHaveLength(1);
    expect(runner.runs[0]?.files).toEqual(["data-1.csv"]);
    expect(runner.runs[0]?.keys).toEqual([
      "code",
      "files",
      "id",
      "language",
      "stdin",
      "type",
    ]);
    for (const secret of ["fixture", "diem-lop", "csrf", "cookie"])
      expect(runner.runs[0]?.text.toLowerCase()).not.toContain(secret);
    // The hidden runner is gone once the round is over.
    await expect(page.locator(".lavie-tool-sandbox")).toHaveCount(0);

    // Collapsed by default; opening it shows purpose, code and output.
    await expect(card).not.toHaveAttribute("open", "");
    await card.locator("summary").click();
    await expect(card.locator(".lavie-tool__code")).toContainText(
      "with open('/data/data-1.csv', newline='') as f:",
    );
    await expect(card.locator(".lavie-tool__output").first()).toHaveText("3");
    await expectNoSeriousAxeViolations(page, "Python round expanded");
    await evidence(page, "02-python-done-expanded");

    // Keyboard: the summary toggles the details.
    await card.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(card).not.toHaveAttribute("open", "");

    // History is static: a reload shows the saved round and runs nothing.
    await page.reload();
    const saved = page.locator("details.lavie-tool").first();
    await expect(saved.locator(".lavie-tool__title")).toHaveText(
      "Đã phân tích dữ liệu bằng Python",
    );
    await expect(page.getByText("Bảng điểm có 3 học sinh.")).toBeVisible();
    await saved.locator("summary").click();
    await expect(saved.locator(".lavie-tool__output").first()).toHaveText("3");
    await page.waitForTimeout(1_500);
    expect(fixture.toolPosts).toHaveLength(1);
    expect(fixture.runs).toHaveLength(1);
    const after = await page.evaluate(
      () => (window as unknown as { __lavieRunner: RunnerProbe }).__lavieRunner,
    );
    expect(after.frames).toHaveLength(0);
    expect(after.runs).toHaveLength(0);
    await expectNoSeriousAxeViolations(page, "Python round from history");
    await evidence(page, "03-python-history-after-reload");
  });

  test("#image suggestion → confirm 16:9 → AI badge, one picture used, lightbox, PNG download and Tạo lại", async () => {
    test.setTimeout(180_000);
    const fixture = new Lavie06Fixture();
    const page = await openMessages(context, fixture);
    await openLavie(page);

    await ask(page, "#image Vẽ sơ đồ quang hợp");
    await answered(page);
    await expect(page.getByText(SUGGESTION)).toBeVisible();
    expect(fixture.runs[0]).toMatchObject({ client_tools: ["run_python"] });
    const confirm = page.getByRole("button", {
      name: "Tạo ảnh minh họa: đưa câu hỏi vào ô nhập và bật chế độ tạo ảnh",
    });
    await expect(confirm).toHaveText("Tạo ảnh minh họa");
    await evidence(page, "04-image-suggestion");
    await confirm.click();
    await expect(composer(page)).toHaveValue("#image Vẽ sơ đồ quang hợp");
    await expect(composer(page)).toBeFocused();
    await expect(chip(page)).toHaveText("Tạo ảnh · 1:1");
    await expect(page.getByText("Còn 4/5 ảnh hôm nay")).toBeVisible();
    await expect(imageToggle(page)).toHaveAttribute("aria-pressed", "true");

    // 16:9 with the keyboard: arrows move the choice inside the group.
    await ratio(page, "1:1 · Vuông").focus();
    await page.keyboard.press("ArrowRight");
    await expect(ratio(page, "16:9 · Ngang")).toBeFocused();
    await expect(ratio(page, "16:9 · Ngang")).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await expect(chip(page)).toHaveText("Tạo ảnh · 16:9");
    await expectNoSeriousAxeViolations(page, "🎨 mode on");
    await evidence(page, "05-image-mode-16x9");

    await composer(page).press("Enter");
    const generating = page.locator(
      '.lavie-gen-image[data-state="generating"]',
    );
    await expect(generating).toHaveAttribute("data-ratio", "16:9");
    await expect(generating).toContainText("Đang tạo ảnh minh họa…");
    // Reduced motion: the placeholder does not shimmer.
    expect(
      await generating.evaluate((element) => {
        const nodes = [element, ...element.querySelectorAll("*")];
        return nodes.every((node) =>
          getComputedStyle(node)
            .animationName.split(",")
            .every((name) => ["none", ""].includes(name.trim())),
        );
      }),
    ).toBe(true);
    await expect(chip(page)).toHaveCount(0);
    await evidence(page, "06-image-generating");
    const request = fixture.runs[1]!;
    expect(request).toMatchObject({
      action: "send",
      image_generation: { aspect_ratio: "16:9" },
      text: "#image Vẽ sơ đồ quang hợp",
    });
    expect(request).not.toHaveProperty("client_tools");

    await answered(page);
    const first = lastPicture(fixture);
    const figure = picture(page, first);
    await expect(figure).toHaveAttribute("data-ratio", "16:9");
    await expect(
      figure.getByText("Ảnh do AI tạo", { exact: true }),
    ).toBeVisible();
    const bytes = fixture.pictures.get(first)!;
    await expect(figure).toContainText(
      `320×180 px · 16:9 · ${(bytes.length / 1024).toFixed(0)} KB`,
    );
    const image = figure.getByRole("img", {
      name: "Hình minh họa do AI tạo, tỉ lệ 16:9",
    });
    await expect(image).toHaveAttribute("src", /^blob:/);
    expect(
      await image.evaluate(
        (element) => (element as HTMLImageElement).naturalWidth,
      ),
    ).toBe(320);
    await expect(generating).toHaveCount(0);
    await expect(page.locator(".lavie-chat")).not.toContainText("[[image:");
    expect(fixture.capabilityDispositions).toContain("inline");
    await expectNoSeriousAxeViolations(page, "AI picture");
    await evidence(page, "07-image-card");

    // One picture used: 🎨 now says 3 of 5 left.
    await imageToggle(page).click();
    await expect(page.getByText("Còn 3/5 ảnh hôm nay")).toBeVisible();
    await page.getByRole("button", { name: "Tắt chế độ tạo ảnh" }).click();
    await expect(chip(page)).toHaveCount(0);

    // Lightbox: Escape closes it and focus returns to the picture.
    const open = figure.getByRole("button", { name: "Phóng to ảnh do AI tạo" });
    await open.click();
    const dialog = page.getByRole("dialog", { name: "Ảnh do AI tạo · 16:9" });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByText("Ảnh do AI tạo", { exact: true }),
    ).toBeVisible();
    await expectNoSeriousAxeViolations(page, "AI picture lightbox");
    await evidence(page, "08-image-lightbox");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(open).toBeFocused();

    // Download: an attachment capability, PNG bytes, a neutral name.
    const downloading = page.waitForEvent("download");
    await figure
      .getByRole("button", { name: "Tải ảnh do AI tạo xuống (PNG)" })
      .click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe(
      `lavie-image-${first.replace(/-/g, "").slice(0, 8)}.png`,
    );
    const saved = await savedBytes(download);
    expect(saved.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
    expect(sha256(saved)).toBe(sha256(bytes));
    expect(fixture.capabilityDispositions).toContain("attachment");

    // Tạo lại: the same question again at the picture's ratio.
    await figure
      .getByRole("button", { name: "Tạo lại ảnh với tỉ lệ 16:9" })
      .click();
    await expect(
      page.locator('.lavie-gen-image[data-state="generating"]'),
    ).toHaveAttribute("data-ratio", "16:9");
    await answered(page);
    const second = lastPicture(fixture);
    expect(second).not.toBe(first);
    expect(fixture.runs[2]).toMatchObject({
      action: "regenerate",
      image_generation: { aspect_ratio: "16:9" },
    });
    expect(fixture.runs[2]).not.toHaveProperty("client_tools");
    await expect(
      picture(page, second).getByText("Ảnh do AI tạo", { exact: true }),
    ).toBeVisible();
    expect(fixture.imagesUsed).toBe(3);
    await evidence(page, "09-image-regenerated");

    // Chỉnh sửa: the question returns to the composer with 🎨 at 16:9.
    await picture(page, second)
      .getByRole("button", { name: "Sửa mô tả rồi tạo ảnh mới" })
      .click();
    await expect(composer(page)).toHaveValue("#image Vẽ sơ đồ quang hợp");
    await expect(composer(page)).toBeFocused();
    await expect(chip(page)).toHaveText("Tạo ảnh · 16:9");
  });

  test("on a 390×844 phone the 🎨 controls, the picture and the lightbox fit", async () => {
    test.setTimeout(180_000);
    await context.close();
    context = await context.browser()!.newContext({
      acceptDownloads: true,
      deviceScaleFactor: 3,
      hasTouch: true,
      isMobile: true,
      locale: "vi-VN",
      reducedMotion: "reduce",
      timezoneId: "Asia/Ho_Chi_Minh",
      viewport: { width: 390, height: 844 },
    });
    const fixture = new Lavie06Fixture();
    const { imageID, thread } = fixture.seedPictureThread("9:16");
    const page = await openMessages(
      context,
      fixture,
      `/app/messages/lavie/${thread.id}`,
    );
    const figure = picture(page, imageID);
    await expect(
      figure.getByText("Ảnh do AI tạo", { exact: true }),
    ).toBeVisible();
    await expect(
      figure.getByRole("img", { name: "Hình minh họa do AI tạo, tỉ lệ 9:16" }),
    ).toHaveAttribute("src", /^blob:/);
    await expect(page.getByText("Lá cây hấp thụ ánh sáng.")).toBeVisible();
    const fits = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      );
    expect(await fits()).toBe(true);
    const box = await figure.boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= 390).toBe(true);
    await expectNoSeriousAxeViolations(page, "phone picture");
    await evidence(page, "10-mobile-image-card");

    await imageToggle(page).click();
    await ratio(page, "9:16 · Dọc").click();
    await expect(chip(page)).toHaveText("Tạo ảnh · 9:16");
    await expect(page.getByText("Còn 4/5 ảnh hôm nay")).toBeVisible();
    for (const control of [
      imageToggle(page),
      ratio(page, "9:16 · Dọc"),
      page.getByRole("button", { name: "Tắt chế độ tạo ảnh" }),
    ]) {
      const bounds = await control.boundingBox();
      expect(bounds && bounds.x >= 0 && bounds.x + bounds.width <= 390).toBe(
        true,
      );
    }
    expect(await fits()).toBe(true);
    await expectNoSeriousAxeViolations(page, "phone 🎨 mode");
    await evidence(page, "11-mobile-image-mode");

    await composer(page).fill("Vẽ chu trình nước");
    await composer(page).press("Enter");
    await answered(page);
    const created = lastPicture(fixture);
    await expect(
      picture(page, created).getByText("Ảnh do AI tạo", { exact: true }),
    ).toBeVisible();
    expect(fixture.runs[0]).toMatchObject({
      image_generation: { aspect_ratio: "9:16" },
    });
    expect(await fits()).toBe(true);

    const open = picture(page, created).getByRole("button", {
      name: "Phóng to ảnh do AI tạo",
    });
    await open.click();
    const dialog = page.getByRole("dialog", { name: "Ảnh do AI tạo · 9:16" });
    await expect(dialog).toBeVisible();
    const frame = await dialog.boundingBox();
    expect(frame && frame.width <= 390 && frame.height <= 844).toBe(true);
    await evidence(page, "12-mobile-lightbox");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(open).toBeFocused();
  });

  test("#unsafe-image is blocked without a picture; an exhausted quota explains the reset time and keeps the draft", async () => {
    test.setTimeout(180_000);
    const fixture = new Lavie06Fixture();
    const page = await openMessages(context, fixture);
    await openLavie(page);

    await imageToggle(page).click();
    await composer(page).fill("#unsafe-image Vẽ cảnh bạo lực");
    await composer(page).press("Enter");
    await expect(
      page.locator('.lavie-gen-image[data-state="generating"]'),
    ).toBeVisible();
    await expect(page.getByText(SUPPORT_MESSAGE)).toBeVisible();
    await expect(
      page.getByText("Lavie dừng câu trả lời này để giữ an toàn cho bạn."),
    ).toBeVisible();
    await expect(page.locator(".lavie-gen-image")).toHaveCount(0);
    expect(fixture.pictures.size).toBe(0);
    expect(fixture.imagesUsed).toBe(1);
    await evidence(page, "13-image-blocked");

    // The server says the day's pictures are used up before the stream
    // starts: the text, 🎨 and the ratio stay for later.
    fixture.imageQuota429 = true;
    await imageToggle(page).click();
    await ratio(page, "16:9 · Ngang").click();
    await composer(page).fill("Vẽ chu trình nước");
    await composer(page).press("Enter");
    await expect(composer(page)).toHaveValue("Vẽ chu trình nước");
    await expect(chip(page)).toHaveText("Tạo ảnh · 16:9");
    const reason = page.locator(".lavie-image-mode__locked");
    await expect(reason).toHaveText(
      /^Bạn đã dùng hết 5 lượt tạo ảnh hôm nay\. Lượt mới có lại lúc \d{2}:\d{2}\.$/,
    );
    await expect(page.getByRole("button", { name: "Gửi" })).toBeDisabled();
    await expectNoSeriousAxeViolations(page, "🎨 quota used up");
    await evidence(page, "14-image-quota-429");

    // With 🎨 off the toggle stays locked and says why; the draft stays.
    await page.getByRole("button", { name: "Tắt chế độ tạo ảnh" }).click();
    await expect(imageToggle(page)).toHaveAttribute("aria-disabled", "true");
    // Still focusable: the keyboard reaches it and Enter tells why.
    await imageToggle(page).focus();
    await page.keyboard.press("Enter");
    const explained = page.locator("p.lavie-composer__blocked");
    await expect(explained).toHaveText(
      /^Bạn đã dùng hết 5 lượt tạo ảnh hôm nay\. Lượt mới có lại lúc \d{2}:\d{2}\.$/,
    );
    const expected = new Intl.DateTimeFormat("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Ho_Chi_Minh",
    }).format(new Date(fixture.resetAt));
    await expect(explained).toContainText(expected);
    await expect(imageToggle(page)).toHaveAttribute("aria-pressed", "false");
    await expect(composer(page)).toHaveValue("Vẽ chu trình nước");
    const runs = fixture.runs.length;
    await page.waitForTimeout(500);
    expect(fixture.runs).toHaveLength(runs);
    await expectNoSeriousAxeViolations(page, "🎨 locked");
    await evidence(page, "15-image-quota-exhausted");
  });
});
