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
  LavieClass,
  LavieClassDocument,
  LavieClassPolicy,
} from "@tutorhub/api-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../app/i18n";
import LavieClassPolicyDialog from "./LavieClassPolicyDialog";

// The PDF reader (pdfjs) is replaced: 320 pages, of which 300 may be indexed.
vi.mock("./lavieClassDocumentText", () => ({
  readLavieClassDocumentPages: vi.fn(async () => ({
    pageCount: 320,
    pages: Array.from({ length: 320 }, (_, index) => ({
      page_number: index + 1,
      text: index % 3 === 0 ? "" : `Trang ${index + 1}: định lý`,
    })),
    versionID: "v1",
  })),
}));

const tenantID = "4b18543a-74de-419f-9fe8-d0c3dfc991eb";
const classID = "8c1f4d2e-3a5b-4c6d-8e7f-9a0b1c2d3e4f";
const fileID = "0f9c2a41-6b0e-4d7c-9a51-2f6e8d3b1c70";

const classroom: LavieClass = {
  class_code: "TOAN10A",
  class_id: classID,
  class_title: "Toán 10A",
  role: "staff",
  policy: {
    allow_full_solutions: true,
    exam_lock_mode: "off",
    exam_lock_until: null,
    version: 3,
  },
};

const document: LavieClassDocument = {
  display_name: "Hình học 10.pdf",
  file_id: fileID,
  indexed_pages: 0,
  page_count: 320,
  size_bytes: 2_400_000,
  updated_at: "2026-12-01T09:00:00Z",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type":
        status >= 400 ? "application/problem+json" : "application/json",
    },
  });
}

interface Call {
  method: string;
  path: string;
  body: unknown;
  ifMatch: string | null;
}

function createApi(options: {
  policies: LavieClassPolicy[];
  put?: (call: Call) => Response;
}) {
  const calls: Call[] = [];
  let reads = 0;
  const fetchMock = vi.fn(async (request: Request) => {
    const path = new URL(request.url).pathname
      .replace(/^\/api\/v1\//, "")
      .replace(`tenants/${tenantID}/lavie/`, "");
    const text = request.method === "GET" ? "" : await request.clone().text();
    const call: Call = {
      body: text ? (JSON.parse(text) as unknown) : null,
      ifMatch: request.headers.get("If-Match"),
      method: request.method,
      path,
    };
    calls.push(call);
    if (path === "auth/csrf") return json({ csrf_token: "csrf" });
    if (path === `classes/${classID}/policy` && request.method === "GET") {
      const policy =
        options.policies[Math.min(reads, options.policies.length - 1)];
      reads += 1;
      return json(policy);
    }
    if (path === `classes/${classID}/policy` && request.method === "PUT")
      return options.put
        ? options.put(call)
        : json({ ...(call.body as object), version: 4 });
    if (path === `classes/${classID}/documents`)
      return json({ items: [document] });
    if (path === `classes/${classID}/documents/${fileID}/pages`)
      return new Response(null, { status: 204 });
    return json(
      { code: "not_found", status: 404, title: "x", type: "about:blank" },
      404,
    );
  });
  return { calls, fetchMock };
}

function renderDialog(fetchMock: ReturnType<typeof vi.fn>) {
  vi.stubGlobal("fetch", fetchMock);
  const onClose = vi.fn();
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider initialLanguage="vi">
        <LavieClassPolicyDialog
          classroom={classroom}
          onClose={onClose}
          returnFocus={null}
          tenantID={tenantID}
        />
      </I18nProvider>
    </QueryClientProvider>,
  );
  return onClose;
}

function policy(overrides: Partial<LavieClassPolicy> = {}): LavieClassPolicy {
  return {
    allow_full_solutions: true,
    custom_instructions: "",
    exam_lock_mode: "off",
    exam_lock_until: null,
    version: 3,
    ...overrides,
  };
}

async function dialog() {
  return within(
    await screen.findByRole("dialog", { name: "Chính sách Lavie · Toán 10A" }),
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("LavieClassPolicyDialog (LAVIE-04B)", () => {
  it("counts the class instructions in UTF-8 bytes and refuses more than 2048", async () => {
    const api = createApi({ policies: [policy()] });
    renderDialog(api.fetchMock);
    const view = await dialog();
    const instructions = await view.findByRole("textbox", {
      name: "Hướng dẫn riêng cho Lavie trong lớp",
    });
    // 683 × 3 bytes = 2049 bytes, only 683 characters.
    fireEvent.change(instructions, { target: { value: "ệ".repeat(683) } });
    expect(view.getByText("2.049/2.048 byte.")).toHaveAttribute(
      "data-over",
      "true",
    );
    expect(instructions).toHaveAttribute("aria-invalid", "true");
    expect(
      view.getByText("Hướng dẫn dài quá 2.048 byte UTF-8."),
    ).toBeInTheDocument();
    fireEvent.click(view.getByRole("button", { name: "Lưu chính sách" }));
    expect(api.calls.some((call) => call.method === "PUT")).toBe(false);

    fireEvent.change(instructions, { target: { value: "ệ".repeat(682) } });
    expect(view.getByText("2.046/2.048 byte.")).not.toHaveAttribute(
      "data-over",
    );
  });

  it("locks the class for 45 minutes with If-Match and reloads after 412", async () => {
    const api = createApi({
      policies: [policy(), policy({ allow_full_solutions: false, version: 5 })],
      put: () =>
        json(
          {
            code: "precondition_failed",
            status: 412,
            title: "Precondition Failed",
            type: "about:blank",
          },
          412,
        ),
    });
    renderDialog(api.fetchMock);
    const view = await dialog();
    fireEvent.click(await view.findByRole("radio", { name: /Khóa Lavie/ }));
    const presets = view.getByRole("group", { name: "Khóa nhanh trong" });
    expect(
      within(presets)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["30 phút", "45 phút", "60 phút", "90 phút", "120 phút"]);
    const before = Date.now();
    fireEvent.click(within(presets).getByRole("button", { name: "45 phút" }));
    fireEvent.click(view.getByRole("button", { name: "Lưu chính sách" }));

    await waitFor(() =>
      expect(api.calls.some((call) => call.method === "PUT")).toBe(true),
    );
    const put = api.calls.find((call) => call.method === "PUT")!;
    expect(put.ifMatch).toBe('"3"');
    const body = put.body as {
      exam_lock_mode: string;
      exam_lock_until: string;
      allow_full_solutions: boolean;
    };
    expect(body.exam_lock_mode).toBe("locked");
    expect(body.allow_full_solutions).toBe(true);
    const until = Date.parse(body.exam_lock_until);
    // Minute precision (datetime-local).
    expect(until).toBeGreaterThan(before + 43 * 60_000);
    expect(until).toBeLessThanOrEqual(before + 46 * 60_000);

    expect(await view.findByRole("alert")).toHaveTextContent(
      /Chính sách vừa được người khác thay đổi/,
    );
    // The newer version is loaded into the form.
    await waitFor(() => expect(view.getByRole("switch")).not.toBeChecked());
    expect(
      api.calls.filter(
        (call) =>
          call.method === "GET" && call.path === `classes/${classID}/policy`,
      ),
    ).toHaveLength(2);
  });

  it("unlocks an active exam lock at once", async () => {
    const api = createApi({
      policies: [
        policy({
          exam_lock_mode: "locked",
          exam_lock_until: new Date(Date.now() + 30 * 60_000).toISOString(),
        }),
      ],
    });
    renderDialog(api.fetchMock);
    const view = await dialog();
    expect(await view.findByText(/Lavie đang bị khóa đến/)).toBeInTheDocument();
    fireEvent.click(view.getByRole("button", { name: "Mở khóa ngay" }));
    await waitFor(() =>
      expect(api.calls.some((call) => call.method === "PUT")).toBe(true),
    );
    const put = api.calls.find((call) => call.method === "PUT")!;
    expect(put.body).toMatchObject({
      exam_lock_mode: "off",
      exam_lock_until: null,
    });
    expect(await view.findByText("Đã lưu chính sách của lớp.")).toBeVisible();
  });

  it("indexes a class PDF in batches of at most 150 pages, up to page 300", async () => {
    const api = createApi({ policies: [policy()] });
    renderDialog(api.fetchMock);
    const view = await dialog();
    expect(
      await view.findByText("Chưa lập chỉ mục · 320 trang"),
    ).toBeInTheDocument();
    fireEvent.click(
      view.getByRole("button", { name: "Lập chỉ mục AI cho Hình học 10.pdf" }),
    );
    expect(
      await view.findByText("Đã lập chỉ mục 300 trang"),
    ).toBeInTheDocument();
    const writes = api.calls.filter(
      (call) => call.path === `classes/${classID}/documents/${fileID}/pages`,
    );
    expect(writes).toHaveLength(2);
    const batches = writes.map(
      (call) => call.body as { page_number: number; text: string }[],
    );
    expect(batches.map((batch) => batch.length)).toEqual([150, 150]);
    expect(batches[0]?.[0]?.page_number).toBe(1);
    expect(batches[1]?.at(-1)?.page_number).toBe(300);
    // Empty pages are written too, so the index knows them.
    expect(batches[0]?.[0]?.text).toBe("");
  });
});
