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
  LavieArtifactType,
  LavieArtifactVersion,
  LavieArtifactVersionSummary,
  LavieMessage,
  LavieThreadDetail,
  TenantCapabilities,
} from "@tutorhub/api-client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../app/i18n";
import { SessionProvider } from "../../app/session";
import { tenantCapabilityQueryKeys } from "../../app/tenantCapabilities";
import { availableTenantCapabilities } from "../../test/tenantCapabilities";
import { utf8ByteLength } from "./lavieArtifactModel";
import { lavieRunStore } from "./lavieRunController";
import { LAVIE_HISTORY_STORAGE_KEY, LavieWorkspace } from "./LavieWorkspace";

/**
 * LAVIE-03B: inline artifact cards, the Artifacts panel (tabs, versions,
 * the `valid: false` lock) and its responsive layout, on the real
 * workspace with a fixture API.
 */
const tenantID = "4b18543a-74de-419f-9fe8-d0c3dfc991eb";
const threadID = "7d6f3c1a-2b4e-4f5a-8c9d-0e1f2a3b4c5d";
const ids = {
  user1: "11111111-1111-4111-8111-111111111111",
  answer1: "22222222-2222-4222-8222-222222222222",
  user2: "33333333-3333-4333-8333-333333333333",
  answer2: "44444444-4444-4444-8444-444444444444",
  demo: "55555555-5555-4555-8555-555555555555",
  broken: "66666666-6666-4666-8666-666666666666",
};
const now = "2026-12-03T08:00:00Z";

const session: CurrentUser = {
  user: {
    id: "be85eb92-0f18-4163-85ba-50e4d343d632",
    email: "teacher@example.com",
    display_name: "Minh Anh",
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

function capabilities(): TenantCapabilities {
  const base = availableTenantCapabilities(tenantID);
  return {
    ...base,
    features: {
      ...base.features,
      lavie_ai: { configured_enabled: true, enabled: true },
    },
  };
}

const sources: Record<string, string> = {
  [`${ids.demo}@1`]: "<!doctype html><p>Phiên bản một</p>",
  [`${ids.demo}@2`]:
    '<!doctype html><input type="range" aria-label="a"><p>Phiên bản hai</p>',
  [`${ids.broken}@1`]: "<div><p>Chưa viết xong",
};

function summary(
  artifactID: string,
  key: string,
  version: number,
  messageID: string,
  offset: number,
  valid = true,
  type: LavieArtifactType = "html",
): LavieArtifactVersionSummary {
  return {
    artifact_id: artifactID,
    message_id: messageID,
    message_offset: offset,
    key,
    version,
    type,
    title: key === "demo" ? "Mô phỏng hàm số" : "Trang dở dang",
    created_at: now,
    bytes: utf8ByteLength(sources[`${artifactID}@${version}`] ?? ""),
    sha256: "a".repeat(64),
    valid,
  };
}

const before1 = "Mô phỏng đầu tiên:";
const before2 = "Bản cập nhật:";
const between = "\nCòn đây là trang chưa xong:";
const demo1 = summary(
  ids.demo,
  "demo",
  1,
  ids.answer1,
  utf8ByteLength(before1),
);
const demo2 = summary(
  ids.demo,
  "demo",
  2,
  ids.answer2,
  utf8ByteLength(before2),
);
const broken1 = summary(
  ids.broken,
  "broken",
  1,
  ids.answer2,
  utf8ByteLength(`${before2}\n[[artifact:demo@2]]\n${between}`),
  false,
);

function message(overrides: Partial<LavieMessage>): LavieMessage {
  return {
    id: ids.user1,
    parent_message_id: null,
    role: "user",
    status: "complete",
    mode: "solve",
    model_alias: "standard",
    content: "Vẽ mô phỏng",
    created_at: now,
    sibling_ids: [overrides.id ?? ids.user1],
    ...overrides,
  };
}

const detail: LavieThreadDetail = {
  thread: {
    id: threadID,
    title: "Mô phỏng hàm số",
    title_source: "auto",
    default_mode: "solve",
    pinned_at: null,
    current_leaf_message_id: ids.answer2,
    last_message_at: now,
    created_at: now,
    updated_at: now,
    version: 5,
  },
  messages: [
    message({}),
    message({
      id: ids.answer1,
      parent_message_id: ids.user1,
      role: "assistant",
      content: `${before1}\n[[artifact:demo@1]]\nXong.`,
      artifacts: [demo1],
    }),
    message({
      id: ids.user2,
      parent_message_id: ids.answer1,
      content: "Thêm thanh trượt",
    }),
    message({
      id: ids.answer2,
      parent_message_id: ids.user2,
      role: "assistant",
      content: `${before2}\n[[artifact:demo@2]]\n${between}\n[[artifact:broken@1]]\n`,
      artifacts: [demo2, broken1],
    }),
  ],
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

function api() {
  return vi.fn(async (request: Request) => {
    const path = new URL(request.url).pathname
      .replace(/^\/api\/v1\//, "")
      .replace(`tenants/${tenantID}/lavie/`, "");
    if (path === "auth/csrf") return json({ csrf_token: "csrf" });
    if (path === "usage")
      return json({
        runs: { used: 1, limit: 50 },
        deep_runs: { used: 0, limit: 5 },
        reset_at: "2026-12-04T00:00:00+07:00",
      });
    if (path === "threads")
      return json({ items: [detail.thread], next_cursor: null });
    if (path === `threads/${threadID}`) return json(detail);
    if (path === `threads/${threadID}/artifacts`)
      return json({
        items: [
          {
            artifact_id: ids.demo,
            key: "demo",
            title: "Mô phỏng hàm số",
            type: "html",
            latest_version: 2,
            versions: [demo1, demo2],
          },
          {
            artifact_id: ids.broken,
            key: "broken",
            title: "Trang dở dang",
            type: "html",
            latest_version: 1,
            versions: [broken1],
          },
        ],
      });
    const version =
      /^threads\/[^/]+\/artifacts\/([^/]+)\/versions\/(\d+)$/.exec(path);
    if (version) {
      const [, artifactID = "", number = "0"] = version;
      const all = [demo1, demo2, broken1].filter(
        (item) => item.artifact_id === artifactID,
      );
      const found = all.find((item) => item.version === Number(number));
      if (!found)
        return json(
          { code: "not_found", status: 404, title: "x", type: "about:blank" },
          404,
        );
      const body: LavieArtifactVersion = {
        ...found,
        content: sources[`${artifactID}@${number}`] ?? "",
        versions: all,
      };
      return json(body);
    }
    return json(
      { code: "not_found", status: 404, title: "x", type: "about:blank" },
      404,
    );
  });
}

/** `(max-width: Npx)` queries answer for a fixed viewport width. */
function viewport(width: number) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => {
      const max = /max-width:\s*(\d+)px/.exec(query);
      return {
        matches: max ? width <= Number(max[1]) : false,
        media: query,
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false,
      };
    },
  });
}

function renderThread(width: number) {
  viewport(width);
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  });
  queryClient.setQueryData(
    tenantCapabilityQueryKeys.detail(tenantID),
    capabilities(),
  );
  vi.stubGlobal("fetch", api());
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider initialLanguage="vi">
        <SessionProvider mode={{ kind: "static", currentUser: session }}>
          <MemoryRouter initialEntries={[`/app/messages/lavie/${threadID}`]}>
            <div className="conversations-page">
              <Routes>
                <Route
                  element={<LavieWorkspace />}
                  path="/app/messages/lavie/:threadId"
                />
              </Routes>
            </div>
          </MemoryRouter>
        </SessionProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
}

async function card(key: string, version: number) {
  await waitFor(() =>
    expect(
      document.querySelector(
        `button[data-artifact-key="${key}"][data-artifact-version="${version}"]`,
      ),
    ).not.toBeNull(),
  );
  return document.querySelector<HTMLButtonElement>(
    `button[data-artifact-key="${key}"][data-artifact-version="${version}"]`,
  )!;
}

function workspace() {
  return document.querySelector<HTMLElement>(".lavie-workspace")!;
}

afterEach(() => {
  cleanup();
  lavieRunStore.clear();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window, "matchMedia");
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe("Lavie artifacts", () => {
  it("turns only server-recorded tokens into cards", async () => {
    renderThread(1440);
    const first = await card("demo", 1);
    expect(first).toHaveAttribute("aria-expanded", "false");
    expect(first).toHaveTextContent("Mô phỏng hàm số");
    expect(first).toHaveTextContent("HTML");
    expect(first).toHaveTextContent("v1");
    const invalid = await card("broken", 1);
    expect(invalid).toHaveTextContent("Chưa hoàn tất — chỉ xem mã nguồn");
    // The token text itself never shows.
    expect(document.body.textContent).not.toContain("[[artifact:");
  });

  it("opens the panel from a card, switches tabs and versions, and closes back to the card", async () => {
    renderThread(1440);
    const opener = await card("demo", 2);
    fireEvent.click(opener);

    // The panel is a lazy chunk: give its first import more time.
    const panel = await screen.findByRole(
      "complementary",
      { name: "Mô phỏng hàm số" },
      { timeout: 5000 },
    );
    expect(opener).toHaveAttribute("aria-expanded", "true");
    expect(opener).toHaveAttribute("aria-controls", panel.id);
    expect(workspace()).toHaveAttribute("data-artifacts", "open");
    expect(workspace()).toHaveAttribute("data-history", "open");

    const tabs = within(panel).getByRole("tablist", { name: "Chế độ xem" });
    const preview = within(tabs).getByRole("tab", { name: "Xem trước" });
    const source = within(tabs).getByRole("tab", { name: "Mã nguồn" });
    expect(preview).toHaveAttribute("aria-selected", "true");

    // The isolated frame: exactly these attributes, no same-origin access.
    await waitFor(() =>
      expect(panel.querySelector("iframe.lavie-artifact-frame")).not.toBeNull(),
    );
    const frame = panel.querySelector("iframe.lavie-artifact-frame")!;
    expect(frame.getAttribute("sandbox")).toBe("allow-scripts");
    expect(frame.getAttribute("allow")).toBe("");
    expect(frame.getAttribute("referrerpolicy")).toBe("no-referrer");
    expect(frame.getAttribute("title")).toContain("Mô phỏng hàm số");
    expect(
      document.querySelectorAll("iframe.lavie-artifact-frame"),
    ).toHaveLength(1);

    fireEvent.click(source);
    expect(source).toHaveAttribute("aria-selected", "true");
    await waitFor(() => expect(panel).toHaveTextContent("Phiên bản hai"));
    // Leaving the preview removes the frame.
    expect(panel.querySelector("iframe")).toBeNull();

    const versions = within(panel).getByRole("combobox", {
      name: "Phiên bản",
    });
    expect(
      within(versions)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["v1", "v2 (mới nhất)"]);
    fireEvent.change(versions, { target: { value: "1" } });
    expect(
      await within(panel).findByText("Bạn đang xem phiên bản cũ (v1)."),
    ).toBeInTheDocument();
    await waitFor(() => expect(panel).toHaveTextContent("Phiên bản một"));
    fireEvent.click(
      within(panel).getByRole("button", { name: "Về bản mới nhất" }),
    );
    await waitFor(() => expect(panel).toHaveTextContent("Phiên bản hai"));
    expect(
      within(panel).queryByText(/Bạn đang xem phiên bản cũ/),
    ).not.toBeInTheDocument();

    fireEvent.click(
      within(panel).getByRole("button", { name: "Đóng Artifacts" }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("complementary", { name: "Mô phỏng hàm số" }),
      ).toBeNull(),
    );
    expect(document.querySelector("iframe")).toBeNull();
    expect(opener).toHaveAttribute("aria-expanded", "false");
    expect(opener).toHaveFocus();
  });

  it("never runs a version the server marked invalid", async () => {
    renderThread(1440);
    fireEvent.click(await card("broken", 1));
    const panel = await screen.findByRole("complementary", {
      name: "Trang dở dang",
    });
    const preview = within(panel).getByRole("tab", { name: "Xem trước" });
    expect(preview).toHaveAttribute("aria-disabled", "true");
    expect(
      within(panel).getByRole("tab", { name: "Mã nguồn" }),
    ).toHaveAttribute("aria-selected", "true");
    fireEvent.click(preview);
    expect(preview).toHaveAttribute("aria-selected", "false");
    expect(
      within(panel).getByText(
        "Artifact chưa hoàn tất nên không được chạy; bạn chỉ xem được mã nguồn.",
      ),
    ).toBeInTheDocument();
    await waitFor(() => expect(panel).toHaveTextContent("Chưa viết xong"));
    expect(document.querySelector("iframe")).toBeNull();
    // Two artifacts in the thread: the switcher lists both.
    expect(
      within(
        within(panel).getByRole("combobox", { name: "Artifact" }),
      ).getAllByRole("option"),
    ).toHaveLength(2);
  });

  it("steps the history aside at 1024px without saving that choice", async () => {
    renderThread(1024);
    await card("demo", 2);
    expect(workspace()).toHaveAttribute("data-history", "open");
    const toggle = screen.getByRole("button", { name: /^Artifacts/ });
    expect(toggle).toHaveTextContent("2");
    fireEvent.click(toggle);
    // The header button opens the newest artifact of the thread.
    await screen.findByRole("complementary", { name: "Trang dở dang" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(workspace()).toHaveAttribute("data-history", "closed");
    expect(workspace()).toHaveAttribute("data-artifacts", "open");
    expect(window.localStorage.getItem(LAVIE_HISTORY_STORAGE_KEY)).toBeNull();

    // Asking for the history back shows it for this session only.
    fireEvent.click(screen.getByRole("button", { name: "Mở lịch sử" }));
    expect(workspace()).toHaveAttribute("data-history", "open");
    expect(window.localStorage.getItem(LAVIE_HISTORY_STORAGE_KEY)).toBeNull();

    fireEvent.click(toggle);
    await waitFor(() =>
      expect(workspace()).toHaveAttribute("data-artifacts", "closed"),
    );
    expect(workspace()).toHaveAttribute("data-history", "open");
    expect(toggle).toHaveFocus();
    expect(window.localStorage.getItem(LAVIE_HISTORY_STORAGE_KEY)).toBeNull();
  });

  it("opens a full-screen Drawer at 375px that Escape closes", async () => {
    renderThread(375);
    const opener = await card("demo", 2);
    fireEvent.click(opener);
    const dialog = await screen.findByRole("dialog", { name: "Artifacts" });
    expect(dialog).toHaveClass("lavie-artifact-drawer");
    expect(
      await within(dialog).findByRole("heading", { name: "Mô phỏng hàm số" }),
    ).toBeInTheDocument();
    expect(workspace()).toHaveAttribute("data-artifacts", "closed");
    expect(
      within(dialog).getByRole("button", { name: "Đóng Artifacts" }),
    ).toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Artifacts" })).toBeNull(),
    );
    expect(document.querySelector("iframe")).toBeNull();
    await waitFor(() => expect(opener).toHaveFocus());
  });
});
