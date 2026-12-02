import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type {
  CurrentUser,
  LavieAttachment,
  LavieMessage,
  LavieThread,
  LavieThreadDetail,
  TenantCapabilities,
} from "@tutorhub/api-client";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../app/i18n";
import { SessionProvider } from "../../app/session";
import { tenantCapabilityQueryKeys } from "../../app/tenantCapabilities";
import { availableTenantCapabilities } from "../../test/tenantCapabilities";
import { findImageMetadata } from "./lavieAttachmentRules";
import { resetLaviePreviewsForTests } from "./laviePreviewCache";
import { LAVIE_QUOTE_STATE_KEY, stageLavieQuote } from "./lavieQuoteHandoff";
import { lavieRunStore } from "./lavieRunController";
import { LavieWorkspace } from "./LavieWorkspace";

/** jsdom has no canvas: the normalized picture is a clean WebP stand-in. */
const CLEAN_WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 14, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38,
  0x20, 2, 0, 0, 0, 0, 0,
]);

vi.mock("./lavieImage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./lavieImage")>()),
  normalizeLavieImage: () =>
    Promise.resolve({
      blob: new Blob([CLEAN_WEBP], { type: "image/webp" }),
      height: 1200,
      mediaType: "image/webp",
      width: 1600,
    }),
}));

const tenantID = "4b18543a-74de-419f-9fe8-d0c3dfc991eb";
const userID = "be85eb92-0f18-4163-85ba-50e4d343d632";
const threadID = "7d6f3c1a-2b4e-4f5a-8c9d-0e1f2a3b4c5d";
const userMessageID = "11111111-1111-4111-8111-111111111111";
const assistantID = "22222222-2222-4222-8222-222222222222";
const conversationID = "99999999-9999-4999-8999-999999999999";
const quotedID = "88888888-8888-4888-8888-888888888888";
const now = "2026-12-02T08:00:00Z";

const session: CurrentUser = {
  user: {
    id: userID,
    email: "student@example.com",
    display_name: "Bảo Ngọc",
    locale: "vi",
    timezone: "Asia/Ho_Chi_Minh",
  },
  active_tenant: {
    id: tenantID,
    slug: "tutorhub-test",
    name: "TutorHub Test",
    role: "teacher",
    is_active: true,
    status: "active",
    version: 1,
  },
  memberships: [],
  permissions: ["tenant.view"],
};

function capabilities(uploads = true): TenantCapabilities {
  const base = availableTenantCapabilities(tenantID);
  return {
    ...base,
    features: {
      ...base.features,
      file_uploads: { configured_enabled: uploads, enabled: uploads },
      lavie_ai: { configured_enabled: true, enabled: true },
    },
  };
}

function file(
  id: string,
  kind: LavieAttachment["kind"],
  name: string,
  status: LavieAttachment["status"] = "attached",
): LavieAttachment {
  return {
    display_name: name,
    id,
    kind,
    media_type: kind === "image" ? "image/webp" : "application/pdf",
    size_bytes: 2048,
    status,
    version: 2,
    ...(kind === "pdf" ? { page_count: 3 } : {}),
  };
}

function message(overrides: Partial<LavieMessage>): LavieMessage {
  return {
    id: userMessageID,
    parent_message_id: null,
    role: "user",
    status: "complete",
    mode: "solve",
    model_alias: "standard",
    content: "Giải giúp mình",
    created_at: now,
    sibling_ids: [overrides.id ?? userMessageID],
    ...overrides,
  };
}

function thread(): LavieThread {
  return {
    id: threadID,
    title: "Bài tập",
    title_source: "auto",
    default_mode: "solve",
    pinned_at: null,
    current_leaf_message_id: assistantID,
    last_message_at: now,
    created_at: now,
    updated_at: now,
    version: 3,
  };
}

const answer = message({
  id: assistantID,
  parent_message_id: userMessageID,
  role: "assistant",
  content: "Mình cùng xem nhé.",
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type":
        status >= 400 ? "application/problem+json" : "application/json",
    },
  });
}

function problem(status: number, code: string) {
  return json({ code, status, title: code, type: "about:blank" }, status);
}

function frame(name: string, data: unknown) {
  return `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
}

function sse(frames: string[]) {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const item of frames) controller.enqueue(encoder.encode(item));
        controller.close();
      },
    }),
    { status: 200, headers: { "Content-Type": "text/event-stream" } },
  );
}

const completed = (assistant: LavieMessage) =>
  frame("run.completed", {
    status: "complete",
    finish_reason: "stop",
    usage: {
      input_tokens: 1,
      cached_input_tokens: 0,
      output_tokens: 1,
      reasoning_tokens: 0,
      cost_micros_usd: 1,
    },
    assistant_message: assistant,
  });

interface Call {
  method: string;
  path: string;
  body: Record<string, unknown>;
}

function createApi(options: {
  detail?: LavieThreadDetail;
  run?: (body: Record<string, unknown>) => Response;
}) {
  const calls: Call[] = [];
  const uploads: Uint8Array[] = [];
  let detail = options.detail;
  let next = 0;
  const intents = new Map<string, Record<string, unknown>>();
  const fetchMock = vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/api\/v1\//, "");
    const method = request.method;
    const lavie = path.replace(`tenants/${tenantID}/lavie/`, "");
    if (/^attachments\/[^/]+\/upload-bytes$/.test(lavie)) {
      calls.push({ body: {}, method, path: lavie });
      if (request.headers.get("X-CSRF-Token") !== "csrf-fixture")
        return problem(403, "csrf");
      const bytes = new Uint8Array(await request.arrayBuffer());
      uploads.push(bytes);
      // The server refuses a picture that still carries EXIF/GPS.
      if (findImageMetadata(bytes))
        return problem(422, "exif_metadata_present");
      return new Response(null, { status: 204 });
    }
    if (/^attachments\/[^/]+\/content$/.test(lavie))
      return new Response(new Blob([CLEAN_WEBP], { type: "image/webp" }));
    if (/^attachments\/[^/]+\/download-capability$/.test(lavie)) {
      const id = lavie.split("/")[1] ?? "";
      return json({
        expires_at: "2026-12-02T08:02:00Z",
        method: "GET",
        url: `/api/v1/tenants/${tenantID}/lavie/attachments/${id}/content`,
      });
    }
    const text = method === "GET" ? "" : await request.clone().text();
    const body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    calls.push({ body, method, path: lavie });
    if (path === "auth/csrf") return json({ csrf_token: "csrf-fixture" });
    if (
      method !== "GET" &&
      request.headers.get("X-CSRF-Token") !== "csrf-fixture"
    )
      return problem(403, "csrf");
    if (lavie === "usage")
      return json({
        runs: { used: 1, limit: 50 },
        deep_runs: { used: 0, limit: 5 },
        reset_at: "2026-12-03T00:00:00+07:00",
      });
    if (lavie === "threads" && method === "GET")
      return json({ items: detail ? [detail.thread] : [], next_cursor: null });
    if (lavie === "attachments/intents") {
      next += 1;
      const id = `aaaaaaaa-0000-4000-8000-00000000000${next}`;
      intents.set(id, body);
      return json({
        attachment: {
          display_name: body.display_name,
          id,
          kind: body.kind,
          media_type: body.declared_media_type,
          size_bytes: body.expected_size_bytes,
          status: "pending",
          version: 1,
        },
        upload: {
          content_length_bytes: body.expected_size_bytes,
          expires_at: "2026-12-02T08:15:00Z",
          method: "PUT",
          required_headers: {
            "Content-Type": String(body.declared_media_type),
          },
          url: `/api/v1/tenants/${tenantID}/lavie/attachments/${id}/upload-bytes`,
        },
      });
    }
    const finalize = /^attachments\/([^/]+)\/finalize$/.exec(lavie);
    if (finalize) {
      const id = finalize[1] ?? "";
      const intent = intents.get(id) ?? {};
      return json({
        display_name: intent.display_name,
        id,
        kind: intent.kind,
        media_type: intent.declared_media_type,
        size_bytes: intent.expected_size_bytes,
        status: "ready",
        version: 2,
      });
    }
    if (lavie === "runs" && method === "POST" && options.run)
      return options.run(body);
    if (lavie === `threads/${threadID}` && method === "GET" && detail)
      return json(detail);
    return problem(404, "not_found");
  });
  return {
    calls,
    fetchMock,
    runs: () => calls.filter((call) => call.path === "runs"),
    setDetail(value: LavieThreadDetail) {
      detail = value;
    },
    uploads,
  };
}

function LocationProbe() {
  const location = useLocation();
  return (
    <output data-testid="location">
      {location.pathname} {JSON.stringify(location.state ?? null)}
    </output>
  );
}

function renderWorkspace(
  entry: string | { pathname: string; state: unknown },
  fetchMock: ReturnType<typeof vi.fn>,
  uploads = true,
) {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  });
  queryClient.setQueryData(
    tenantCapabilityQueryKeys.detail(tenantID),
    capabilities(uploads),
  );
  vi.stubGlobal("fetch", fetchMock);
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider initialLanguage="vi">
        <SessionProvider mode={{ kind: "static", currentUser: session }}>
          <MemoryRouter initialEntries={[entry]}>
            <div className="conversations-page">
              <Routes>
                <Route
                  element={<LavieWorkspace />}
                  path="/app/messages/lavie"
                />
                <Route
                  element={<LavieWorkspace />}
                  path="/app/messages/lavie/:threadId"
                />
              </Routes>
            </div>
            <LocationProbe />
          </MemoryRouter>
        </SessionProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
}

function composer() {
  return screen.getByRole("textbox", { name: "Nhắn cho Lavie" });
}

function sendButton() {
  return screen.getByRole("button", { name: "Gửi" });
}

function photo(name = "de-bai.jpg") {
  return new File([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], name, {
    type: "image/jpeg",
  });
}

function paste(target: HTMLElement, files: File[], text = "") {
  fireEvent.paste(target, {
    clipboardData: {
      files,
      getData: (type: string) => (type === "text/plain" ? text : ""),
      types: files.length ? ["Files"] : ["text/plain"],
    },
  });
}

async function readyChip(name: string) {
  const list = await screen.findByRole("list", { name: "Tệp đính kèm" });
  await waitFor(() =>
    expect(
      within(list).getByText(name).closest("li")?.getAttribute("data-status"),
    ).toBe("ready"),
  );
  return list;
}

beforeEach(() => {
  let count = 0;
  Object.assign(URL, {
    createObjectURL: vi.fn(() => {
      count += 1;
      return `blob:http://localhost/${count}`;
    }),
    revokeObjectURL: vi.fn(),
  });
});

afterEach(() => {
  cleanup();
  lavieRunStore.clear();
  resetLaviePreviewsForTests();
  vi.unstubAllGlobals();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

describe("Lavie attachments", () => {
  it("attaches a pasted picture, uploads it without EXIF and sends it with no text", async () => {
    const sent = message({
      content: "",
      attachments: [
        file(
          "aaaaaaaa-0000-4000-8000-000000000001",
          "image",
          "de-bai.webp",
          "attached",
        ),
      ],
    });
    const api = createApi({
      run: () =>
        sse([
          frame("run.started", {
            run_id: "33333333-3333-4333-8333-333333333333",
            thread_id: threadID,
            thread_created: true,
            assistant_message_id: assistantID,
            mode: "solve",
            model_alias: "standard",
            user_message: sent,
          }),
          completed(answer),
        ]),
    });
    api.setDetail({ thread: thread(), messages: [sent, answer] });
    renderWorkspace("/app/messages/lavie", api.fetchMock);

    expect(sendButton()).toBeDisabled();
    paste(composer(), [photo()]);
    await readyChip("de-bai.jpg");
    expect(screen.getByText(/Ảnh · /)).toBeInTheDocument();
    expect(findImageMetadata(api.uploads[0] ?? new Uint8Array())).toBe(false);
    expect(
      api.calls.find((call) => call.path === "attachments/intents")?.body,
    ).toMatchObject({
      declared_media_type: "image/webp",
      display_name: "de-bai.webp",
      kind: "image",
    });

    expect(sendButton()).toBeEnabled();
    fireEvent.click(sendButton());
    await waitFor(() => expect(api.runs()).toHaveLength(1));
    const body = api.runs()[0]?.body ?? {};
    expect(body).toMatchObject({
      action: "send",
      attachment_ids: ["aaaaaaaa-0000-4000-8000-000000000001"],
    });
    expect(body).not.toHaveProperty("text");
    expect(body).not.toHaveProperty("quote");

    // The question shows its picture; the lightbox closes on Escape and
    // gives focus back to the thumbnail.
    const thumb = await screen.findByRole("button", {
      name: "Xem ảnh de-bai.webp",
    });
    fireEvent.click(thumb);
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("img", { name: "de-bai.webp" }),
    ).toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(thumb).toHaveFocus());
    // The composer's tray was emptied by the send.
    expect(document.querySelector(".lavie-tray")).toBeNull();
  });

  it("takes dropped files, and keeps text and ready files when the send gets 429", async () => {
    const api = createApi({ run: () => problem(429, "quota_exceeded") });
    renderWorkspace("/app/messages/lavie", api.fetchMock);

    const chat = screen.getByRole("region", {
      name: "Trò chuyện với Lavie AI",
    });
    const notes = new File(["Đề cương ôn tập\nCâu 1"], "on-tap.txt", {
      type: "text/plain",
    });
    const transfer = { files: [notes], types: ["Files"] };
    fireEvent.dragEnter(chat, { dataTransfer: transfer });
    expect(
      screen.getByText("Thả ảnh đề bài hoặc tài liệu vào đây"),
    ).toBeInTheDocument();
    fireEvent.drop(chat, { dataTransfer: transfer });
    expect(
      screen.queryByText("Thả ảnh đề bài hoặc tài liệu vào đây"),
    ).toBeNull();
    await readyChip("on-tap.txt");
    expect(
      api.calls.find((call) => call.path.endsWith("/finalize"))?.body,
    ).toMatchObject({ extracted_text: "Đề cương ôn tập\nCâu 1" });

    fireEvent.change(composer(), { target: { value: "Tóm tắt giúp mình" } });
    fireEvent.keyDown(composer(), { key: "Enter" });
    await waitFor(() =>
      expect(document.querySelector(".lavie-notice")).toHaveTextContent(
        "Bạn đã dùng hết lượt hỏi Lavie hiện tại.",
      ),
    );
    expect(composer()).toHaveValue("Tóm tắt giúp mình");
    await readyChip("on-tap.txt");
    expect(api.runs()[0]?.body).toMatchObject({
      attachment_ids: ["aaaaaaaa-0000-4000-8000-000000000001"],
      text: "Tóm tắt giúp mình",
    });
  });

  it("brings a quoted message from Messages, and on 409 lets the user drop the quote", async () => {
    let attempt = 0;
    const api = createApi({
      run: () => {
        attempt += 1;
        return attempt === 1
          ? problem(409, "message_unavailable")
          : problem(503, "lavie_unavailable");
      },
    });
    const nonce = stageLavieQuote({
      conversationID,
      excerpt: "Cho tam giác ABC vuông tại A…",
      kind: "text",
      messageID: quotedID,
    });
    renderWorkspace(
      {
        pathname: "/app/messages/lavie",
        state: { [LAVIE_QUOTE_STATE_KEY]: nonce },
      },
      api.fetchMock,
    );

    expect(
      await screen.findByText("Cho tam giác ABC vuông tại A…"),
    ).toBeInTheDocument();
    // The nonce leaves history at once; nothing reaches web storage.
    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(
        "/app/messages/lavie null",
      ),
    );
    await waitFor(() => expect(composer()).toHaveFocus());
    expect(sendButton()).toBeEnabled();

    fireEvent.change(composer(), { target: { value: "Giải thích đề này" } });
    fireEvent.click(sendButton());
    await waitFor(() =>
      expect(document.querySelector(".lavie-notice")).toHaveTextContent(
        "Tin nhắn được trích dẫn đã bị thu hồi hoặc không còn khả dụng.",
      ),
    );
    expect(api.runs()[0]?.body).toMatchObject({
      quote: { conversation_id: conversationID, message_id: quotedID },
      text: "Giải thích đề này",
    });
    expect(composer()).toHaveValue("Giải thích đề này");

    const notice = document.querySelector(".lavie-notice") as HTMLElement;
    fireEvent.click(
      within(notice).getByRole("button", { name: "Bỏ trích dẫn" }),
    );
    expect(screen.queryByText("Cho tam giác ABC vuông tại A…")).toBeNull();
    expect(composer()).toHaveValue("Giải thích đề này");

    fireEvent.click(sendButton());
    await waitFor(() => expect(api.runs()).toHaveLength(2));
    expect(api.runs()[1]?.body).not.toHaveProperty("quote");
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index) ?? "";
      expect(window.localStorage.getItem(key) ?? "").not.toContain("tam giác");
    }
  });

  it("edits a question with files into a new branch, keeping at least one file", async () => {
    const asked = message({
      attachments: [
        file("bbbbbbbb-0000-4000-8000-000000000001", "image", "hinh.webp"),
        file("bbbbbbbb-0000-4000-8000-000000000002", "pdf", "de-thi.pdf"),
      ],
      content: "Giải câu 3",
    });
    const api = createApi({
      detail: { thread: thread(), messages: [asked, answer] },
      run: () => problem(503, "lavie_unavailable"),
    });
    renderWorkspace(`/app/messages/lavie/${threadID}`, api.fetchMock);

    expect(await screen.findByText("de-thi.pdf")).toBeInTheDocument();
    expect(screen.getByText(/PDF · 2 KB · 3 trang/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Tải xuống de-thi.pdf" }),
    ).toBeInTheDocument();

    const question = screen
      .getByText("Giải câu 3")
      .closest("article") as HTMLElement;
    fireEvent.click(within(question).getByRole("button", { name: "Sửa" }));
    const editor = screen.getByRole("textbox", { name: "Sửa câu hỏi" });
    fireEvent.click(screen.getByRole("button", { name: "Gỡ hinh.webp" }));
    const locked = screen.getByRole("button", { name: "Gỡ de-thi.pdf" });
    expect(locked).toHaveAttribute("aria-disabled", "true");
    expect(
      screen.getByText(
        "Câu hỏi đã sửa cần giữ ít nhất một tệp. Muốn bỏ hết tệp, hãy gửi câu hỏi mới.",
      ),
    ).toBeInTheDocument();
    fireEvent.click(locked);
    expect(screen.getByText("de-thi.pdf")).toBeInTheDocument();

    fireEvent.change(editor, { target: { value: "Giải câu 4" } });
    fireEvent.keyDown(editor, { key: "Enter" });
    await waitFor(() => expect(api.runs()).toHaveLength(1));
    expect(api.runs()[0]?.body).toMatchObject({
      action: "edit",
      attachment_ids: ["bbbbbbbb-0000-4000-8000-000000000002"],
      parent_message_id: userMessageID,
      text: "Giải câu 4",
    });
    // 503: the edit form comes back as it was sent.
    expect(
      await screen.findByRole("textbox", { name: "Sửa câu hỏi" }),
    ).toHaveValue("Giải câu 4");
    expect(screen.queryByRole("button", { name: "Gỡ hinh.webp" })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Gỡ de-thi.pdf" }),
    ).toBeInTheDocument();
  });

  it("explains a disabled + when uploads are off and never uploads", async () => {
    const api = createApi({});
    renderWorkspace("/app/messages/lavie", api.fetchMock, false);

    const plus = screen.getByRole("button", { name: "Đính kèm tệp" });
    expect(plus).toHaveAttribute("aria-disabled", "true");
    expect(plus).toHaveAccessibleDescription(
      "Tổ chức đã tắt tải tệp lên. Bạn vẫn nhắn chữ và hỏi về tin nhắn được.",
    );
    fireEvent.click(plus);
    expect(
      document.querySelector(".lavie-composer__blocked"),
    ).toHaveTextContent("Tổ chức đã tắt tải tệp lên.");
    paste(composer(), [photo()]);
    expect(screen.queryByRole("list", { name: "Tệp đính kèm" })).toBeNull();
    expect(api.calls.some((call) => call.path.startsWith("attachments"))).toBe(
      false,
    );
  });

  it("refuses a file type Lavie cannot read, with a reason on the chip", async () => {
    const api = createApi({});
    renderWorkspace("/app/messages/lavie", api.fetchMock);
    const input =
      document.querySelector<HTMLInputElement>('input[type="file"]');
    expect(input?.accept).toContain(".pdf");
    fireEvent.change(input as HTMLInputElement, {
      target: { files: [new File(["MZ"], "setup.exe")] },
    });
    const list = await screen.findByRole("list", { name: "Tệp đính kèm" });
    expect(
      within(list).getByText("Định dạng không được hỗ trợ hoặc tệp bị hỏng."),
    ).toBeInTheDocument();
    expect(sendButton()).toBeDisabled();
    fireEvent.click(within(list).getByRole("button", { name: "Gỡ setup.exe" }));
    expect(screen.queryByRole("list", { name: "Tệp đính kèm" })).toBeNull();
  });
});
