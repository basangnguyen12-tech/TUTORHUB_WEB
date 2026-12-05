import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type BrowserContext,
  type Locator,
  type Page,
  type Route,
} from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { deflateRawSync } from "node:zlib";

// LAVIE-02B: files and quotes in the Lavie workspace, on the Vite dev server
// against a deterministic fixture Core API (same harness as LAVIE-01B).
// Attachment intents, finalize and downloads are served by `page.route`;
// the inline `PUT …/upload-bytes` and the SSE `POST …/lavie/runs` go
// through a small in-page fetch shim so the fixture sees the exact bytes the
// browser produced. No real provider, B2 bucket or shared service is used.
const origin = "http://127.0.0.1:5173";
const tenantID = randomUUID();
const teacherID = randomUUID();
const studentID = randomUUID();
const conversationID = randomUUID();
const now = () => new Date().toISOString();

type Mode = "tutor" | "solve" | "deep";
type Status = "complete" | "streaming" | "interrupted" | "failed" | "blocked";
type AttachmentKind =
  | "image"
  | "pdf"
  | "pdf_page_image"
  | "document"
  | "spreadsheet"
  | "code"
  | "text";
type AttachmentStatus =
  "pending" | "ready" | "attached" | "rejected" | "expired";

interface StoredAttachment {
  id: string;
  clientID: string;
  displayName: string;
  kind: AttachmentKind;
  mediaType: string;
  size: number;
  checksum: string;
  status: AttachmentStatus;
  version: number;
  parentID?: string;
  pageNumber?: number;
  pageCount?: number;
  extractedText?: string;
  bytes?: Buffer;
}

interface MessageQuote {
  conversation_id: string;
  message_id: string;
  excerpt: string;
  kind: "text" | "code";
}

interface StoredMessage {
  id: string;
  parent_message_id: string | null;
  role: "user" | "assistant";
  status: Status;
  mode: Mode;
  model_alias: "standard" | "deep";
  content: string;
  created_at: string;
  feedback_rating: -1 | 1 | null;
  feedback_reason: string | null;
  reasoning_summary: string | null;
  attachmentIDs: string[];
  quote: MessageQuote | null;
}

interface StoredThread {
  id: string;
  client_thread_id: string;
  title: string;
  title_source: "auto" | "user";
  default_mode: Mode;
  pinned_at: string | null;
  current_leaf_message_id: string | null;
  last_message_at: string;
  created_at: string;
  updated_at: string;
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

interface UploadResult {
  status: number;
  problem?: unknown;
}

interface RecordedCall {
  method: string;
  path: string;
  body: unknown;
}

function problemBody(status: number, code: string) {
  return { code, status, title: code, type: "about:blank" };
}

/** A message of the class conversation the teacher can ask Lavie about. */
function classMessage(sequence: number, content: string) {
  return {
    id: randomUUID(),
    conversation_id: conversationID,
    sequence,
    client_message_id: randomUUID(),
    author: { user_id: studentID, display_name: "Trần Minh Anh" },
    content,
    attachments: [],
    state: "active",
    version: 1,
    created_at: now(),
    updated_at: now(),
  };
}

const classMessages = [
  classMessage(1, "Bài 3: Tìm x biết 2x + 3 = 11. Ai giải giúp mình với?"),
  classMessage(2, "Bài 4: Chứng minh tam giác ABC cân tại A."),
];

class LavieFilesFixture {
  lavieEnabled = true;
  uploadsEnabled = true;
  quotaRetryAfter = 0;
  /** Messages the server reports as recalled or no longer visible. */
  unavailable = new Set<string>();
  threads = new Map<string, StoredThread>();
  attachments = new Map<string, StoredAttachment>();
  keys = new Map<string, string>();
  pending = new Map<string, { text: string; title: string | null }>();
  calls: RecordedCall[] = [];
  runs: Record<string, unknown>[] = [];
  uploads: { id: string; bytes: Buffer; contentType: string | null }[] = [];
  usage = { runs: { used: 0, limit: 50 }, deep_runs: { used: 0, limit: 5 } };

  attachmentView(item: StoredAttachment) {
    return {
      id: item.id,
      display_name: item.displayName,
      kind: item.kind,
      media_type: item.mediaType,
      size_bytes: item.size,
      status: item.status,
      version: item.version,
      ...(item.pageCount !== undefined ? { page_count: item.pageCount } : {}),
    };
  }

  byName(name: string) {
    return [...this.attachments.values()].find(
      (item) => item.displayName === name,
    );
  }

  project(thread: StoredThread, message: StoredMessage) {
    const { attachmentIDs, quote, ...rest } = message;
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
      ...(quote ? { quote } : {}),
    };
  }

  threadView(thread: StoredThread) {
    return {
      id: thread.id,
      title: thread.title,
      title_source: thread.title_source,
      default_mode: thread.default_mode,
      pinned_at: thread.pinned_at,
      current_leaf_message_id: thread.current_leaf_message_id,
      last_message_at: thread.last_message_at,
      created_at: thread.created_at,
      updated_at: thread.updated_at,
      version: thread.version,
    };
  }

  detail(thread: StoredThread) {
    const result: StoredMessage[] = [];
    let current = thread.messages.find(
      (item) => item.id === thread.current_leaf_message_id,
    );
    while (current) {
      result.unshift(current);
      const parent = current.parent_message_id;
      current = thread.messages.find((item) => item.id === parent);
    }
    return {
      thread: this.threadView(thread),
      messages: result.map((item) => this.project(thread, item)),
    };
  }

  findMessage(id: string) {
    for (const thread of this.threads.values()) {
      const message = thread.messages.find((item) => item.id === id);
      if (message) return { message, thread };
    }
    return null;
  }

  message(
    partial: Pick<
      StoredMessage,
      "role" | "content" | "parent_message_id" | "mode"
    > &
      Partial<Pick<StoredMessage, "attachmentIDs" | "quote">>,
    status: Status = "complete",
  ): StoredMessage {
    return {
      id: randomUUID(),
      status,
      model_alias: partial.mode === "deep" ? "deep" : "standard",
      created_at: now(),
      feedback_rating: null,
      feedback_reason: null,
      reasoning_summary: null,
      attachmentIDs: [],
      quote: null,
      ...partial,
    };
  }

  // --- attachments -------------------------------------------------------

  intent(body: Record<string, unknown>) {
    if (!this.uploadsEnabled)
      return { status: 403, data: problemBody(403, "feature_disabled") };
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
        ...(typeof body.parent_attachment_id === "string"
          ? {
              parentID: body.parent_attachment_id,
              pageNumber: Number(body.page_number),
            }
          : {}),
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

  /** The bytes the browser PUT: size, checksum and metadata are checked. */
  upload(
    pathname: string,
    base64: string,
    contentType: string | null,
  ): UploadResult {
    const match = /\/lavie\/attachments\/([^/]+)\/upload-bytes$/.exec(pathname);
    const item = this.attachments.get(match?.[1] ?? "");
    if (!item || item.status !== "pending")
      return { status: 404, problem: problemBody(404, "not_found") };
    const bytes = Buffer.from(base64, "base64");
    this.uploads.push({ id: item.id, bytes, contentType });
    if (bytes.length !== item.size)
      return { status: 422, problem: problemBody(422, "size_mismatch") };
    if (createHash("sha256").update(bytes).digest("hex") !== item.checksum)
      return { status: 422, problem: problemBody(422, "checksum_mismatch") };
    if (
      (item.kind === "image" || item.kind === "pdf_page_image") &&
      bytes.includes(Buffer.from("Exif\0\0", "latin1"))
    )
      return {
        status: 422,
        problem: problemBody(422, "exif_metadata_present"),
      };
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
    if (typeof body.extracted_text === "string")
      item.extractedText = body.extracted_text;
    if (typeof body.page_count === "number") item.pageCount = body.page_count;
    item.status = "ready";
    item.version += 1;
    return { status: 200, data: this.attachmentView(item) };
  }

  // --- runs ----------------------------------------------------------------

  run(body: Record<string, unknown>): RunPlan {
    this.runs.push(body);
    if (!this.lavieEnabled)
      return { status: 403, problem: problemBody(403, "feature_disabled") };
    if (this.quotaRetryAfter > 0) {
      const retryAfter = this.quotaRetryAfter;
      this.quotaRetryAfter = 0;
      return {
        status: 429,
        retryAfter,
        problem: problemBody(429, "quota_exceeded"),
      };
    }
    const action = String(body.action);
    const mode = (body.mode as Mode | undefined) ?? "solve";
    const key = String(body.idempotency_key);
    if (this.keys.has(key))
      return { status: 409, problem: problemBody(409, "idempotency_replay") };

    let quote: MessageQuote | null = null;
    const reference = body.quote as
      { conversation_id?: string; message_id?: string } | undefined;
    if (reference) {
      const source = classMessages.find(
        (item) => item.id === reference.message_id,
      );
      if (
        !source ||
        reference.conversation_id !== conversationID ||
        this.unavailable.has(source.id)
      )
        return {
          status: 409,
          problem: problemBody(409, "message_unavailable"),
        };
      quote = {
        conversation_id: conversationID,
        message_id: source.id,
        excerpt: source.content,
        kind: "text",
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
          title_source: "auto",
          default_mode: mode,
          pinned_at: null,
          current_leaf_message_id: null,
          last_message_at: now(),
          created_at: now(),
          updated_at: now(),
          version: 1,
          messages: [],
        };
      }
    }
    if (!thread) return { status: 404, problem: problemBody(404, "not_found") };

    let parent: string | null;
    let original: StoredMessage | undefined;
    if (action === "edit") {
      original = thread.messages.find(
        (item) => item.id === body.parent_message_id,
      );
      if (!original || original.role !== "user")
        return { status: 422, problem: problemBody(422, "validation_error") };
      parent = original.parent_message_id;
    } else {
      parent =
        typeof body.parent_message_id === "string"
          ? body.parent_message_id
          : thread.current_leaf_message_id;
    }

    // Sources: new ready files, or (edit) files of the original question.
    // An edit without IDs keeps every file of the original.
    const requested = Array.isArray(body.attachment_ids)
      ? body.attachment_ids.map(String)
      : action === "edit" && original
        ? original.attachmentIDs
        : [];
    const inherited = new Set(original?.attachmentIDs ?? []);
    const bound: StoredAttachment[] = [];
    for (const id of requested) {
      const item = this.attachments.get(id);
      const usable =
        item &&
        (item.status === "ready" ||
          (item.status === "attached" && inherited.has(id)));
      if (!item || !usable)
        return { status: 404, problem: problemBody(404, "sources_missing") };
      bound.push(item);
    }
    // Pages of an original PDF follow it.
    for (const item of this.attachments.values()) {
      if (
        item.parentID &&
        inherited.has(item.id) &&
        bound.some((entry) => entry.id === item.parentID) &&
        !bound.includes(item)
      )
        bound.push(item);
    }

    if (created) this.threads.set(thread.id, thread);
    const question = typeof body.text === "string" ? body.text : "";
    const user = this.message({
      role: "user",
      content: question,
      parent_message_id: parent,
      mode,
      attachmentIDs: bound.map((item) => item.id),
      quote,
    });
    for (const item of bound) item.status = "attached";
    thread.messages.push(user);
    const names = bound
      .filter((item) => item.kind !== "pdf_page_image")
      .map((item) => item.displayName);
    const text =
      action === "edit"
        ? `Với đề mới, mình xem lại ${names.join(" và ")} và giải **từng bước**.`
        : names.length > 0
          ? `Mình đã đọc ${names.join(", ")}. **Bước 1:** ghi lại dữ kiện của đề.`
          : quote
            ? "Về tin nhắn bạn trích dẫn: chuyển 3 sang vế phải được **2x = 8**, nên **x = 4**."
            : "Mình đã nhận câu hỏi. **Bước 1:** đọc kỹ đề.";
    const assistant = this.message(
      { role: "assistant", content: "", parent_message_id: user.id, mode },
      "streaming",
    );
    thread.messages.push(assistant);
    thread.current_leaf_message_id = assistant.id;
    thread.last_message_at = now();
    thread.version += 1;
    this.keys.set(key, assistant.id);
    this.usage.runs.used += 1;
    const title = created ? "Bài tập có tệp đính kèm" : null;
    this.pending.set(assistant.id, { text, title });

    const frames: Frame[] = [
      {
        event: "run.started",
        data: {
          run_id: randomUUID(),
          thread_id: thread.id,
          thread_created: created,
          assistant_message_id: assistant.id,
          mode: assistant.mode,
          model_alias: assistant.model_alias,
          user_message: this.project(thread, user),
        },
        delay: 20,
      },
    ];
    (text.match(/[\s\S]{1,24}/g) ?? []).forEach((chunk, seq) =>
      frames.push({
        event: "text.delta",
        data: { seq, text: chunk },
        delay: 10,
      }),
    );
    if (title)
      frames.push({
        event: "thread.updated",
        data: { thread_id: thread.id, title },
        delay: 10,
      });
    frames.push({ event: "run.completed", data: null, delay: 0 });
    return { status: 200, assistantID: assistant.id, frames };
  }

  finish(assistantID: string) {
    const found = this.findMessage(assistantID);
    const pending = this.pending.get(assistantID);
    if (!found || !pending) return null;
    found.message.content = pending.text;
    found.message.status = "complete";
    if (pending.title && found.thread.title_source === "auto")
      found.thread.title = pending.title;
    found.thread.version += 1;
    return {
      status: "complete",
      finish_reason: "stop",
      usage: {
        input_tokens: 220,
        cached_input_tokens: 0,
        output_tokens: 60,
        reasoning_tokens: 0,
        cost_micros_usd: 120,
      },
      assistant_message: this.project(found.thread, found.message),
    };
  }

  abort(assistantID: string, delivered: string) {
    const found = this.findMessage(assistantID);
    if (!found || found.message.status !== "streaming") return;
    found.message.content = delivered;
    found.message.status = "interrupted";
    found.thread.version += 1;
  }
}

const classConversation = {
  id: conversationID,
  kind: "class",
  class_id: randomUUID(),
  class_status: "active",
  title: "Lớp Toán 9A",
  participants: [],
  viewer_access: {
    can_post_messages: true,
    can_upload_attachments: false,
    can_moderate_chat: false,
    can_create_polls: false,
    can_pin_messages: false,
    can_react_messages: true,
  },
  participant_chat_enabled: true,
  unread_count: 0,
  unread_count_capped: false,
  created_at: now(),
  updated_at: now(),
};

function capabilities(fixture: LavieFilesFixture) {
  const available = { available: true, reason: "available" };
  return {
    tenant_id: tenantID,
    version: 0,
    can_manage_overrides: false,
    features: {
      conversations: { configured_enabled: true, enabled: true },
      file_uploads: {
        configured_enabled: fixture.uploadsEnabled,
        enabled: fixture.uploadsEnabled,
      },
      lavie_ai: {
        configured_enabled: fixture.lavieEnabled,
        enabled: fixture.lavieEnabled,
      },
      lavie_student_full_solutions: { configured_enabled: true, enabled: true },
    },
    operations: { create_conversation: available },
    quotas: {},
  };
}

async function serveApi(page: Page, fixture: LavieFilesFixture) {
  await page.route("**/api/v1/**", async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.split("/api/v1/").pop() ?? "";
    const method = request.method();
    let body: unknown = null;
    if (
      method !== "GET" &&
      (request.headers()["content-type"] ?? "").includes("json")
    ) {
      try {
        body = request.postDataJSON() as unknown;
      } catch {
        body = null;
      }
    }
    fixture.calls.push({ body, method, path });
    const json = (
      data: unknown,
      status = 200,
      headers: Record<string, string> = {},
    ) =>
      route.fulfill({
        body: JSON.stringify(data),
        contentType:
          status >= 400 ? "application/problem+json" : "application/json",
        headers: { "cache-control": "no-store", ...headers },
        status,
      });
    const problem = (status: number, code: string) =>
      json(problemBody(status, code), status);
    if (path === "auth/csrf") return json({ csrf_token: "fixture" });
    if (method !== "GET" && request.headers()["x-csrf-token"] !== "fixture")
      return problem(403, "csrf");
    if (path === `tenants/${tenantID}/capabilities`)
      return json(capabilities(fixture));
    if (path === "conversations" && method === "GET")
      return json({ items: [classConversation], next_cursor: null });
    if (path === `conversations/${conversationID}` && method === "GET")
      return json(classConversation);
    if (path === `conversations/${conversationID}/messages` && method === "GET")
      return json({
        items: [...classMessages].reverse(),
        read_state: null,
        unread_count: 0,
        unread_count_capped: false,
      });
    if (path.startsWith("conversations/") && method !== "GET")
      return route.fulfill({ status: 204 });

    const lavie = path.startsWith(`tenants/${tenantID}/lavie/`)
      ? path.slice(`tenants/${tenantID}/lavie/`.length)
      : null;
    if (lavie === null)
      return method === "GET" ? json({ items: [] }) : problem(404, "not_found");
    if (!fixture.lavieEnabled) return problem(403, "feature_disabled");
    const input = (body ?? {}) as Record<string, unknown>;
    if (lavie === "usage")
      return json({
        ...fixture.usage,
        reset_at: new Date(Date.now() + 864e5).toISOString(),
      });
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
      const item = fixture.attachments.get(id);
      if (attachment[2] === "finalize" && method === "POST") {
        const result = fixture.finalize(id, input);
        return json(result.data, result.status);
      }
      if (!item || !item.bytes || item.status === "expired")
        return problem(404, "not_found");
      if (attachment[2] === "download-capability")
        return json({
          url: `/api/v1/tenants/${tenantID}/lavie/attachments/${id}/content`,
          method: "GET",
          expires_at: new Date(Date.now() + 3e5).toISOString(),
        });
      return route.fulfill({
        body: item.bytes,
        contentType: item.mediaType,
        headers: {
          "cache-control": "no-store",
          "content-disposition": "attachment",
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
    const threadMatch = /^threads\/([^/]+)(\/branch)?$/.exec(lavie);
    if (threadMatch) {
      const thread = fixture.threads.get(threadMatch[1] ?? "");
      if (!thread) return problem(404, "not_found");
      if (threadMatch[2] && method === "POST") {
        let leaf = String((input as { message_id?: string }).message_id);
        for (;;) {
          const children = thread.messages
            .filter((item) => item.parent_message_id === leaf)
            .sort((a, b) => b.created_at.localeCompare(a.created_at));
          if (!children[0]) break;
          leaf = children[0].id;
        }
        thread.current_leaf_message_id = leaf;
        thread.version += 1;
        return json(fixture.detail(thread));
      }
      if (method === "GET") return json(fixture.detail(thread));
    }
    if (/^runs\/[^/]+\/cancel$/.test(lavie) && method === "POST")
      return route.fulfill({ status: 204 });
    if (method === "GET") return json({ items: [] });
    return problem(404, "not_found");
  });
}

/**
 * In-page stand-ins for the SSE body of POST …/lavie/runs and for the inline
 * PUT …/upload-bytes (whose Blob body the fixture must see byte for byte).
 */
function installShim() {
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
    __lavieAbort: (assistantID: string, delivered: string) => Promise<void>;
    __lavieUpload: (
      pathname: string,
      base64: string,
      csrf: string | null,
      contentType: string | null,
    ) => Promise<{ status: number; problem?: unknown }>;
  };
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
        request.headers.get("Content-Type"),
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
    const frames = plan.frames;
    const encoder = new TextEncoder();
    let delivered = "";
    let timer = 0;
    let finished = false;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        let index = 0;
        const step = async () => {
          const frame = frames[index++];
          if (!frame || finished) return;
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
          if (frame.event === "text.delta")
            delivered += (data as { text: string }).text;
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
          void bridge.__lavieAbort(assistantID, delivered);
          try {
            controller.error(new DOMException("Aborted", "AbortError"));
          } catch {
            // Already closed.
          }
        });
        void step();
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
  fixture: LavieFilesFixture,
  path = "/app/messages",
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
  await page.exposeFunction(
    "__lavieAbort",
    (assistantID: string, delivered: string) =>
      fixture.abort(assistantID, delivered),
  );
  await page.exposeFunction(
    "__lavieUpload",
    (
      pathname: string,
      base64: string,
      csrf: string | null,
      contentType: string | null,
    ) =>
      csrf === "fixture"
        ? fixture.upload(pathname, base64, contentType)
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
        'createRoot(document.getElementById("root")).render(h(query.QueryClientProvider,{client:new query.QueryClient({defaultOptions:{queries:{retry:false}}})},h(I18nProvider,{initialLanguage:"vi"},h(SessionProvider,{mode:{kind:"static",currentUser:data.session}},h(router.BrowserRouter,null,h("main",{style:{display:"flex",height:"100dvh"}},routes))))));',
      ].join("\n");
      await route.fulfill({
        contentType: "text/html",
        body:
          '<!doctype html><html lang="vi"><head><title>Tin nhắn</title><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0"><div id="root"></div><script type="module">' +
          bootstrap +
          "</script></body></html>",
      });
    },
  );
  await page.goto(origin + path);
  return page;
}

// --- test files ------------------------------------------------------------

interface FilePayload {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

/** An APP1 marker block with an EXIF GPS IFD (latitude reference "N"). */
function exifApp1() {
  const tiff = Buffer.alloc(44);
  tiff.write("MM", 0, "latin1");
  tiff.writeUInt16BE(42, 2);
  tiff.writeUInt32BE(8, 4);
  tiff.writeUInt16BE(1, 8);
  tiff.writeUInt16BE(0x8825, 10); // GPSInfo pointer
  tiff.writeUInt16BE(4, 12);
  tiff.writeUInt32BE(1, 14);
  tiff.writeUInt32BE(26, 18);
  tiff.writeUInt32BE(0, 22);
  tiff.writeUInt16BE(1, 26);
  tiff.writeUInt16BE(0x0001, 28); // GPSLatitudeRef
  tiff.writeUInt16BE(2, 30);
  tiff.writeUInt32BE(2, 32);
  tiff.write("N\0", 36, "latin1");
  tiff.writeUInt32BE(0, 40);
  const body = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]);
  const header = Buffer.alloc(4);
  header.writeUInt16BE(0xffe1, 0);
  header.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([header, body]);
}

/** A photo of a handwritten problem, drawn by the browser itself. */
async function photo(
  page: Page,
  options: { width: number; height: number; label: string; exif?: boolean },
): Promise<Buffer> {
  const base64 = await page.evaluate(
    async ({ width, height, label, type }) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("2D canvas is unavailable");
      context.fillStyle = "#fffdf5";
      context.fillRect(0, 0, width, height);
      context.strokeStyle = "#3a6df0";
      context.lineWidth = Math.max(4, Math.round(width / 200));
      context.strokeRect(24, 24, width - 48, height - 48);
      context.fillStyle = "#1f2a44";
      context.font = `${Math.round(height / 9)}px sans-serif`;
      context.fillText(label, width * 0.08, height * 0.45);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, type, 0.85),
      );
      if (!blob) throw new Error("Canvas encoding failed");
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = "";
      for (let index = 0; index < bytes.length; index += 0x8000)
        binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
      return btoa(binary);
    },
    {
      width: options.width,
      height: options.height,
      label: options.label,
      type: options.exif ? "image/jpeg" : "image/png",
    },
  );
  const encoded = Buffer.from(base64, "base64");
  if (!options.exif) return encoded;
  // Insert EXIF right after SOI, as a phone camera would.
  return Buffer.concat([
    encoded.subarray(0, 2),
    exifApp1(),
    encoded.subarray(2),
  ]);
}

function pdfString(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

/** A one-page text PDF (Helvetica, WinAnsi) with a valid xref table. */
function textPdf(lines: readonly string[]) {
  const content = lines
    .map(
      (line, index) =>
        `BT /F1 ${index === 0 ? 24 : 16} Tf 72 ${740 - index * 34} Td (${pdfString(line)}) Tj ET`,
    )
    .join("\n");
  const bodies = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [4 0 R] /Count 1 >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents 5 0 R >>",
    `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`,
  ];
  let output = "%PDF-1.7\n%âãÏÓ\n";
  const offsets: number[] = [];
  bodies.forEach((body, index) => {
    offsets.push(Buffer.byteLength(output, "latin1"));
    output += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(output, "latin1");
  output += `xref\n0 ${bodies.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets)
    output += `${String(offset).padStart(10, "0")} 00000 n \n`;
  output += `trailer\n<< /Size ${bodies.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(output, "latin1");
}

const crcTable = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1)
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

function crc32(bytes: Buffer) {
  let value = 0xffffffff;
  for (const byte of bytes)
    value = (crcTable[(value ^ byte) & 0xff] ?? 0) ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}

/** A deflated ZIP archive, as Word writes it. */
function zip(parts: readonly { name: string; data: string }[]) {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const part of parts) {
    const name = Buffer.from(part.name, "utf8");
    const raw = Buffer.from(part.data, "utf8");
    const body = deflateRawSync(raw);
    const crc = crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, body);
    centrals.push(central, name);
    offset += local.length + name.length + body.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(parts.length, 8);
  end.writeUInt16LE(parts.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

function docx(paragraphs: readonly string[]) {
  const w = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  return zip([
    {
      name: "[Content_Types].xml",
      data: '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    },
    {
      name: "word/document.xml",
      data: `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="${w}"><w:body>${paragraphs
        .map(
          (text) =>
            `<w:p><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`,
        )
        .join("")}</w:body></w:document>`,
    },
  ]);
}

const files = {
  pdf: (): FilePayload => ({
    name: "bai-tap.pdf",
    mimeType: "application/pdf",
    buffer: textPdf([
      "Bai 2: Giai he phuong trinh",
      "x + y = 5",
      "x - y = 1",
      "Tim x va y thoa man ca hai phuong trinh tren.",
    ]),
  }),
  docx: (): FilePayload => ({
    name: "de-cuong.docx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    buffer: docx([
      "Đề cương ôn tập chương 3",
      "Giải hệ phương trình bậc nhất hai ẩn.",
    ]),
  }),
  csv: (): FilePayload => ({
    name: "diem.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Họ tên,Điểm\nAn,9.5\nBình,8\n", "utf8"),
  }),
  text: (name: string, content: string): FilePayload => ({
    name,
    mimeType: name.endsWith(".md") ? "text/markdown" : "text/plain",
    buffer: Buffer.from(content, "utf8"),
  }),
};

async function chooseFiles(trigger: Locator, payloads: FilePayload[]) {
  const [chooser] = await Promise.all([
    trigger.page().waitForEvent("filechooser"),
    trigger.click(),
  ]);
  await chooser.setFiles(payloads);
}

function toTransfer(payloads: FilePayload[]) {
  return payloads.map((item) => ({
    name: item.name,
    mimeType: item.mimeType,
    base64: item.buffer.toString("base64"),
  }));
}

/** Ctrl+V of copied pictures: a paste event carrying files and no text. */
async function pasteFiles(target: Locator, payloads: FilePayload[]) {
  await target.evaluate((element, items) => {
    const data = new DataTransfer();
    for (const item of items)
      data.items.add(
        new File(
          [Uint8Array.from(atob(item.base64), (char) => char.charCodeAt(0))],
          item.name,
          { type: item.mimeType },
        ),
      );
    element.dispatchEvent(
      new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData: data,
      }),
    );
  }, toTransfer(payloads));
}

/** Drags files over `target`; drops them unless `drop` is false. */
async function dragFiles(
  target: Locator,
  payloads: FilePayload[],
  drop = true,
) {
  const transfer = await target.page().evaluateHandle((items) => {
    const data = new DataTransfer();
    for (const item of items)
      data.items.add(
        new File(
          [Uint8Array.from(atob(item.base64), (char) => char.charCodeAt(0))],
          item.name,
          { type: item.mimeType },
        ),
      );
    return data;
  }, toTransfer(payloads));
  await target.dispatchEvent("dragenter", { dataTransfer: transfer });
  await target.dispatchEvent("dragover", { dataTransfer: transfer });
  if (drop) await target.dispatchEvent("drop", { dataTransfer: transfer });
  return transfer;
}

// --- page helpers ------------------------------------------------------------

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

function sendButton(page: Page) {
  return page.locator(".lavie-composer").getByRole("button", { name: "Gửi" });
}

function composerTray(page: Page) {
  return page.locator(".lavie-composer .lavie-tray");
}

function chip(scope: Locator, name: string) {
  return scope.locator("li.lavie-file").filter({ hasText: name });
}

function lastAnswer(page: Page) {
  return page.locator(".lavie-turn--assistant").last();
}

async function noHorizontalScroll(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBe(true);
}

/** Messages "…" → ✨ Hỏi Lavie AI on a class message. */
async function askLavieAbout(page: Page, messageID: string) {
  const row = page.locator(
    `li.conversation-message[data-message-id="${messageID}"]`,
  );
  await row.scrollIntoViewIfNeeded();
  await row.hover();
  await row.getByRole("button", { name: "Thêm", exact: true }).click();
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem").first()).toHaveText("Hỏi Lavie AI");
  await menu.getByRole("menuitem", { name: "Hỏi Lavie AI" }).click();
  await expect(page).toHaveURL(/\/app\/messages\/lavie$/);
}

test.skip(
  process.env.E2E_MODE?.trim() === "staging",
  "The Lavie fixture harness runs only against the local Vite server.",
);

test.describe("LAVIE-02B files and quotes in Lavie AI", () => {
  let context: BrowserContext;

  test.beforeEach(async ({ browser }) => {
    context = await browser.newContext({
      acceptDownloads: true,
      locale: "vi-VN",
      reducedMotion: "reduce",
      viewport: { width: 1366, height: 860 },
    });
  });

  test.afterEach(async () => {
    await context.close();
  });

  test("a pasted photo loses its EXIF, is ≤ 1600 px, is sent without text and opens in a lightbox", async () => {
    const fixture = new LavieFilesFixture();
    const page = await openMessages(context, fixture, "/app/messages/lavie");
    await expect(composer(page)).toBeVisible();

    const original = await photo(page, {
      width: 2400,
      height: 1500,
      label: "Bài 5: 2x + 3 = 11",
      exif: true,
    });
    expect(original.includes(Buffer.from("Exif\0\0", "latin1"))).toBe(true);
    await composer(page).focus();
    await pasteFiles(composer(page), [
      { name: "de-bai.jpg", mimeType: "image/jpeg", buffer: original },
    ]);

    const tray = composerTray(page);
    // The tray keeps the picked name; the stored copy is a WebP.
    const item = chip(tray, "de-bai.jpg");
    await expect(item).toHaveAttribute("data-status", "ready");
    await expect(item.locator("img")).toHaveCount(1);
    // Uploaded once, re-encoded by the canvas: no EXIF/GPS, right checksum.
    expect(fixture.uploads).toHaveLength(1);
    const [upload] = fixture.uploads;
    expect(upload?.contentType).toBe("image/webp");
    expect(upload?.bytes.includes(Buffer.from("Exif", "latin1"))).toBe(false);
    expect(upload?.bytes.length ?? 0).toBeLessThan(original.length);
    const intent = fixture.calls.find((call) =>
      call.path.endsWith("/lavie/attachments/intents"),
    );
    expect(intent?.body).toMatchObject({
      declared_media_type: "image/webp",
      display_name: "de-bai.webp",
      kind: "image",
    });

    // A ready file alone may be sent: the run carries no empty text.
    await expect(composer(page)).toHaveValue("");
    await expect(sendButton(page)).toBeEnabled();
    await evidence(page, "01-pasted-photo-ready");
    await expectNoSeriousAxeViolations(page, "photo tray");
    await sendButton(page).click();
    await expect(lastAnswer(page)).toContainText("Mình đã đọc de-bai.webp");
    const run = fixture.runs.at(-1) ?? {};
    expect(run).not.toHaveProperty("text");
    expect(run.attachment_ids).toEqual([fixture.byName("de-bai.webp")?.id]);
    await expect(tray).toHaveCount(0);

    const question = page.locator(".lavie-turn--user").last();
    const open = question.getByRole("button", { name: "Xem ảnh de-bai.webp" });
    await expect(open.locator("img")).toBeVisible();
    await evidence(page, "02-photo-question");
    await open.click();
    const lightbox = page.getByRole("dialog", { name: "de-bai.webp" });
    await expect(lightbox).toBeVisible();
    const stage = lightbox.getByRole("img", { name: "de-bai.webp" });
    await expect(stage).toBeVisible();
    const size = await stage.evaluate((element) => {
      const image = element as HTMLImageElement;
      return { width: image.naturalWidth, height: image.naturalHeight };
    });
    expect(size).toEqual({ width: 1600, height: 1000 });
    await evidence(page, "03-photo-lightbox");
    await expectNoSeriousAxeViolations(page, "lightbox");
    await page.keyboard.press("Escape");
    await expect(lightbox).toBeHidden();
    await expect(open).toBeFocused();
  });

  test("+ and drop read PDF, DOCX and CSV in the browser; a 429 keeps the text and the files", async () => {
    const fixture = new LavieFilesFixture();
    fixture.quotaRetryAfter = 2;
    const page = await openMessages(context, fixture, "/app/messages/lavie");
    await composer(page).fill("Tóm tắt giúp mình ba tệp này");

    await chooseFiles(page.getByRole("button", { name: "Đính kèm tệp" }), [
      files.pdf(),
      files.csv(),
    ]);
    const region = page.getByRole("region", {
      name: "Trò chuyện với Lavie AI",
    });
    const transfer = await dragFiles(region, [files.docx()], false);
    await expect(page.locator(".lavie-drop")).toBeVisible();
    await expect(page.locator(".lavie-drop")).toContainText(
      "Thả ảnh đề bài hoặc tài liệu vào đây",
    );
    await evidence(page, "04-drop-overlay");
    await region.dispatchEvent("drop", { dataTransfer: transfer });
    await expect(page.locator(".lavie-drop")).toHaveCount(0);
    // The browser did not navigate to the dropped file.
    await expect(page).toHaveURL(/\/app\/messages\/lavie$/);

    const tray = composerTray(page);
    await expect(
      tray.locator('li.lavie-file[data-status="ready"]'),
    ).toHaveCount(3);
    await expect(chip(tray, "bai-tap.pdf")).toContainText("1 trang");
    // No <img> for documents: only an icon.
    await expect(tray.locator("img")).toHaveCount(0);
    const finalized = (name: string) => {
      const id = fixture.byName(name)?.id ?? "missing";
      return fixture.calls.find((call) =>
        call.path.endsWith(`/attachments/${id}/finalize`),
      )?.body as { extracted_text?: string; page_count?: number } | undefined;
    };
    expect(finalized("bai-tap.pdf")?.extracted_text).toContain(
      "Bai 2: Giai he phuong trinh",
    );
    expect(finalized("bai-tap.pdf")?.page_count).toBe(1);
    expect(finalized("de-cuong.docx")?.extracted_text).toContain(
      "Giải hệ phương trình bậc nhất hai ẩn.",
    );
    expect(finalized("diem.csv")?.extracted_text).toContain("Họ tên,Điểm");
    expect(fixture.byName("de-cuong.docx")?.kind).toBe("document");

    // 429: the notice counts down; text and files stay for the retry.
    await composer(page).press("Enter");
    const notice = page.locator(".lavie-notice");
    await expect(notice).toContainText(
      "Bạn đã dùng hết lượt hỏi Lavie hiện tại.",
    );
    await expect(composer(page)).toHaveValue("Tóm tắt giúp mình ba tệp này");
    await expect(
      tray.locator('li.lavie-file[data-status="ready"]'),
    ).toHaveCount(3);
    await evidence(page, "05-quota-keeps-files");
    await expect(notice).toContainText("Bạn có thể gửi lại ngay bây giờ.", {
      timeout: 8_000,
    });
    await sendButton(page).click();
    await expect(lastAnswer(page)).toContainText("Mình đã đọc");
    const run = fixture.runs.at(-1) ?? {};
    expect(run.text).toBe("Tóm tắt giúp mình ba tệp này");
    expect(
      [...((run.attachment_ids as string[] | undefined) ?? [])].sort(),
    ).toEqual(
      ["bai-tap.pdf", "diem.csv", "de-cuong.docx"]
        .map((name) => fixture.byName(name)?.id ?? "")
        .sort(),
    );

    const question = page.locator(".lavie-turn--user").last();
    const download = question.getByRole("button", {
      name: "Tải xuống bai-tap.pdf",
    });
    await expect(download).toBeVisible();
    await expect(question.locator("img")).toHaveCount(0);
    await evidence(page, "06-file-cards");
    await expectNoSeriousAxeViolations(page, "file cards");
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      download.click(),
    ]);
    expect(file.suggestedFilename()).toBe("bai-tap.pdf");
  });

  test("✨ Hỏi Lavie AI quotes a class message; a recalled one gives 409 and Bỏ trích dẫn keeps the text", async () => {
    const fixture = new LavieFilesFixture();
    const [askable, recalled] = classMessages;
    if (!askable || !recalled) throw new Error("fixture messages are missing");
    fixture.unavailable.add(recalled.id);
    const page = await openMessages(
      context,
      fixture,
      `/app/messages/${conversationID}`,
    );
    await askLavieAbout(page, askable.id);

    const quoteChip = page.locator(".lavie-composer .lavie-quote-chip");
    await expect(quoteChip).toContainText("Trích dẫn từ cuộc trò chuyện");
    await expect(quoteChip).toContainText("Bài 3: Tìm x biết 2x + 3 = 11");
    await expect(composer(page)).toBeFocused();
    // The excerpt never travels in history state or web storage.
    await expect
      .poll(() =>
        page.evaluate(
          () => (history.state as { usr?: unknown } | null)?.usr ?? null,
        ),
      )
      .toBeNull();
    const storage = await page.evaluate(() =>
      JSON.stringify([
        history.state,
        Object.entries(localStorage),
        Object.entries(sessionStorage),
      ]),
    );
    expect(storage).not.toContain("2x + 3 = 11");
    await evidence(page, "07-quote-chip");
    await expectNoSeriousAxeViolations(page, "quote chip");

    await composer(page).fill("Giải thích giúp mình bước chuyển vế");
    await composer(page).press("Enter");
    await expect(lastAnswer(page)).toContainText("Về tin nhắn bạn trích dẫn");
    expect(fixture.runs.at(-1)?.quote).toEqual({
      conversation_id: conversationID,
      message_id: askable.id,
    });
    const card = page.locator(".lavie-turn--user").last().locator("figure");
    await expect(card).toContainText("Trích dẫn từ cuộc trò chuyện");
    await expect(card).toContainText("Bài 3: Tìm x biết 2x + 3 = 11");
    await expect(quoteChip).toHaveCount(0);

    // A message recalled meanwhile: 409, the text and the quote stay.
    // LAVIE-UI-REDESIGN-01: the studio hides the Messages list; its sidebar
    // leads back to Messages.
    await page
      .getByRole("navigation", { name: "Lịch sử trò chuyện" })
      .getByRole("link", { name: "Về Tin nhắn" })
      .click();
    await page.getByRole("link", { name: /^Lớp Toán 9A/ }).click();
    await askLavieAbout(page, recalled.id);
    await expect(quoteChip).toContainText("Bài 4: Chứng minh tam giác ABC");
    await composer(page).fill("Gợi ý cách chứng minh");
    await composer(page).press("Enter");
    const notice = page.locator(".lavie-notice");
    await expect(notice).toContainText(
      "Tin nhắn được trích dẫn đã bị thu hồi hoặc không còn khả dụng.",
    );
    await expect(composer(page)).toHaveValue("Gợi ý cách chứng minh");
    await expect(quoteChip).toBeVisible();
    await evidence(page, "08-quote-unavailable");
    await expectNoSeriousAxeViolations(page, "quote unavailable");
    await notice.getByRole("button", { name: "Bỏ trích dẫn" }).click();
    await expect(quoteChip).toHaveCount(0);
    await expect(notice).toHaveCount(0);
    await expect(composer(page)).toHaveValue("Gợi ý cách chứng minh");
    await composer(page).press("Enter");
    await expect(lastAnswer(page)).toContainText("Mình đã nhận câu hỏi");
    expect(fixture.runs.at(-1)).not.toHaveProperty("quote");
    expect(fixture.runs.at(-1)?.text).toBe("Gợi ý cách chứng minh");
  });

  test("editing a question with files keeps the last file locked and sends a new branch with a new file", async () => {
    const fixture = new LavieFilesFixture();
    const page = await openMessages(context, fixture, "/app/messages/lavie");
    const picture = await photo(page, {
      width: 900,
      height: 600,
      label: "Hình vẽ bài 6",
    });
    await chooseFiles(page.getByRole("button", { name: "Đính kèm tệp" }), [
      { name: "anh-de.png", mimeType: "image/png", buffer: picture },
      files.text("ghi-chu.txt", "Ghi chú: đề bài ở trang 42."),
    ]);
    await expect(
      composerTray(page).locator('li.lavie-file[data-status="ready"]'),
    ).toHaveCount(2);
    await composer(page).fill("Xem giúp mình hai tệp này");
    await composer(page).press("Enter");
    await expect(lastAnswer(page)).toContainText("Mình đã đọc");
    const first = page.locator(".lavie-turn--user").last();

    await first.getByRole("button", { name: "Sửa" }).click();
    const form = page.locator(".lavie-edit");
    const editor = form.getByRole("textbox", { name: "Sửa câu hỏi" });
    await expect(editor).toBeFocused();
    await expect(form.locator("li.lavie-file")).toHaveCount(2);
    await form.getByRole("button", { name: "Gỡ ghi-chu.txt" }).click();
    // The last file of the question cannot go: no IDs would inherit them all.
    const locked = form.getByRole("button", { name: "Gỡ anh-de.png" });
    await expect(locked).toHaveAttribute("aria-disabled", "true");
    await locked.click({ force: true });
    await expect(chip(form, "anh-de.png")).toBeVisible();
    await expect(form.locator(".lavie-tray__hint")).toBeVisible();
    await evidence(page, "09-edit-last-file-locked");

    await chooseFiles(form.getByRole("button", { name: "Đính kèm tệp" }), [
      files.text("cau-hoi-moi.md", "## Đề mới\nTính diện tích tam giác ABC."),
    ]);
    await expect(chip(form, "cau-hoi-moi.md")).toHaveAttribute(
      "data-status",
      "ready",
    );
    await expect(locked).not.toHaveAttribute("aria-disabled", "true");
    await editor.fill("Chỉ xem ảnh và đề mới");
    await expectNoSeriousAxeViolations(page, "edit with files");
    await form.getByRole("button", { name: "Gửi" }).click();

    await expect(lastAnswer(page)).toContainText("Với đề mới");
    const run = fixture.runs.at(-1) ?? {};
    expect(run.action).toBe("edit");
    expect(
      [...((run.attachment_ids as string[] | undefined) ?? [])].sort(),
    ).toEqual(
      [
        fixture.byName("anh-de.png")?.id ?? "",
        fixture.byName("cau-hoi-moi.md")?.id ?? "",
      ].sort(),
    );
    const edited = page.locator(".lavie-turn--user").last();
    await expect(edited).toContainText("Chỉ xem ảnh và đề mới");
    await expect(
      edited.getByRole("button", { name: "Xem ảnh anh-de.png" }),
    ).toBeVisible();
    await expect(
      edited.getByRole("button", { name: "Tải xuống cau-hoi-moi.md" }),
    ).toBeVisible();
    await expect(edited).not.toContainText("ghi-chu.txt");
    const branches = page.getByRole("group", { name: "Phiên bản 2 trên 2" });
    await expect(branches).toBeVisible();
    await evidence(page, "10-edit-new-branch");
    await branches.getByRole("button", { name: "Phiên bản trước" }).click();
    await expect(page.locator(".lavie-turn--user").last()).toContainText(
      "ghi-chu.txt",
    );
  });

  test("uploads off explains + and refuses drops; at 375 px the tray and quote fit, axe passes and nothing is stored", async () => {
    const fixture = new LavieFilesFixture();
    fixture.uploadsEnabled = false;
    const page = await openMessages(context, fixture, "/app/messages/lavie");
    const attach = page.getByRole("button", { name: "Đính kèm tệp" });
    await expect(attach).toHaveAttribute("aria-disabled", "true");
    await attach.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".lavie-composer__blocked")).toHaveText(
      "Tổ chức đã tắt tải tệp lên. Bạn vẫn nhắn chữ và hỏi về tin nhắn được.",
    );
    await expect(
      page.locator('.lavie-composer input[type="file"]'),
    ).toHaveCount(0);
    const region = page.getByRole("region", {
      name: "Trò chuyện với Lavie AI",
    });
    await dragFiles(region, [files.text("bi-mat.txt", "không gửi")]);
    await expect(page.locator(".lavie-drop")).toHaveCount(0);
    await expect(page).toHaveURL(/\/app\/messages\/lavie$/);
    await expect(composerTray(page)).toHaveCount(0);
    expect(
      fixture.calls.filter((call) => call.path.includes("/attachments")),
    ).toEqual([]);
    await evidence(page, "11-uploads-off");
    await expectNoSeriousAxeViolations(page, "uploads off");
    await page.close();

    // Uploads on: a quote and two files in the composer at 375 px.
    fixture.uploadsEnabled = true;
    const [askable] = classMessages;
    if (!askable) throw new Error("fixture messages are missing");
    const mobile = await openMessages(
      context,
      fixture,
      `/app/messages/${conversationID}`,
    );
    await askLavieAbout(mobile, askable.id);
    await mobile.setViewportSize({ width: 375, height: 812 });
    const picture = await photo(mobile, {
      width: 1200,
      height: 800,
      label: "Bài 7",
    });
    await chooseFiles(mobile.getByRole("button", { name: "Đính kèm tệp" }), [
      {
        name: "anh-chup-bai-tap-rat-dai-cua-hoc-sinh.png",
        mimeType: "image/png",
        buffer: picture,
      },
      files.pdf(),
    ]);
    const tray = composerTray(mobile);
    await expect(
      tray.locator('li.lavie-file[data-status="ready"]'),
    ).toHaveCount(2);
    await expect(
      mobile.locator(".lavie-composer .lavie-quote-chip"),
    ).toBeVisible();
    await composer(mobile).fill("Nháp có tệp của học sinh");
    await noHorizontalScroll(mobile);
    await evidence(mobile, "12-mobile-tray-quote");
    await expectNoSeriousAxeViolations(mobile, "mobile tray and quote");

    const stored = await mobile.evaluate(() => ({
      local: JSON.stringify(Object.entries(localStorage)),
      session: JSON.stringify(Object.entries(sessionStorage)),
    }));
    expect(stored.local).not.toMatch(
      /2x \+ 3 = 11|anh-chup-bai-tap|bai-tap\.pdf|Nháp có tệp/,
    );
    expect(stored.session).not.toMatch(
      /2x \+ 3 = 11|anh-chup-bai-tap|bai-tap\.pdf/,
    );
    // A reload forgets the quote and the files.
    await mobile.reload();
    await expect(composer(mobile)).toBeVisible();
    await expect(mobile.locator(".lavie-quote-chip")).toHaveCount(0);
    await expect(composerTray(mobile)).toHaveCount(0);
    await noHorizontalScroll(mobile);
  });
});
