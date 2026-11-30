import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { Conversation, ConversationPage } from "@tutorhub/api-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../app/i18n";
import {
  ChatForwardDialog,
  type ChatForwardSummary,
} from "./ChatForwardDialog";
import type { ChatForwardItem } from "./chatForward";

// MSG-SYNC-05B (ADR-0048 v2 §6): multi-message forward with a note and
// per-step idempotent retries.

const tenantID = "4b18543a-74de-419f-9fe8-d0c3dfc991eb";
const targetID = "e1f5c0de-5d2a-4a8f-9a57-3c0f0b6a1d11";

const target: Conversation = {
  created_at: "2026-08-03T09:00:00Z",
  id: targetID,
  kind: "class",
  participants: [],
  title: "Lớp Toán 9",
  unread_count: 0,
  unread_count_capped: false,
  updated_at: "2026-08-03T09:00:00Z",
  viewer_access: { can_post_messages: true },
};

function item(index: number, excerpt: string): ChatForwardItem {
  return {
    authorName: index % 2 === 0 ? "Cô Mai" : "Trần Minh Anh",
    excerpt,
    id: `m-${index}`,
    payload: { attachments: [], content: excerpt },
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type":
        status >= 400 ? "application/problem+json" : "application/json",
    },
  });
}

function sentMessage(body: { client_message_id: string; content: string }) {
  return {
    author: { display_name: "Cô Mai", user_id: "u-teacher" },
    client_message_id: body.client_message_id,
    content: body.content,
    conversation_id: targetID,
    created_at: "2026-08-03T09:10:00Z",
    id: crypto.randomUUID(),
    sequence: 9,
    state: "active",
    updated_at: "2026-08-03T09:10:00Z",
    version: 1,
  };
}

/** A Core API whose message POSTs can fail once on a given content. */
function forwardFetch(options: { failOnce?: string } = {}) {
  const posts: { client_message_id: string; content: string }[] = [];
  let failed = false;
  const mock = vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    if (url.pathname.endsWith("/api/v1/auth/csrf")) {
      return jsonResponse({ csrf_token: "forward-csrf" });
    }
    if (url.pathname === "/api/v1/conversations") {
      return jsonResponse({ items: [target] } satisfies ConversationPage);
    }
    if (
      request.method === "POST" &&
      url.pathname.endsWith(`/conversations/${targetID}/messages`)
    ) {
      const body = (await request.json()) as {
        client_message_id: string;
        content: string;
      };
      posts.push(body);
      if (!failed && body.content === options.failOnce) {
        failed = true;
        return jsonResponse({ status: 500, title: "Internal error" }, 500);
      }
      return jsonResponse(sentMessage(body), 201);
    }
    return jsonResponse({ code: "not_found", status: 404 }, 404);
  });
  return { mock, posts };
}

function renderDialog(
  items: readonly ChatForwardItem[],
  fetchMock: ReturnType<typeof forwardFetch>["mock"],
  skippedCount = 0,
) {
  vi.stubGlobal("fetch", fetchMock);
  const onClose = vi.fn<(summary: ChatForwardSummary) => void>();
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            mutations: { retry: false },
            queries: { retry: false },
          },
        })
      }
    >
      <I18nProvider initialLanguage="en">
        <ChatForwardDialog
          avatar={() => <span aria-hidden="true">•</span>}
          items={items}
          onClose={onClose}
          skippedCount={skippedCount}
          tenantID={tenantID}
        />
      </I18nProvider>
    </QueryClientProvider>,
  );
  return { dialog: screen.getByRole("dialog", { name: "Forward" }), onClose };
}

describe("ChatForwardDialog (MSG-SYNC-05B)", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("previews a batch, sends it in order with the note and resumes a retry after the steps that landed", async () => {
    const api = forwardFetch({ failOnce: "Bài 2" });
    const { dialog, onClose } = renderDialog(
      [item(1, "Bài 1"), item(2, "Bài 2"), item(3, "Bài 3"), item(4, "Bài 4")],
      api.mock,
      1,
    );

    const preview = within(dialog).getByRole("figure");
    expect(preview).toHaveTextContent("Forward 4 messages");
    expect(within(preview).getAllByRole("listitem")).toHaveLength(3);
    expect(preview).toHaveTextContent("Trần Minh Anh: Bài 1");
    expect(preview).toHaveTextContent("+1 more messages");
    expect(preview).toHaveTextContent(
      "Skipped 1 messages that can't be forwarded",
    );

    const note = within(dialog).getByRole("textbox", {
      name: "Accompanying note",
    });
    expect(note).toHaveAttribute("maxlength", "500");
    fireEvent.change(note, { target: { value: "  Các em xem lại nhé  " } });
    expect(dialog).toHaveTextContent("22/500");

    fireEvent.click(
      await within(dialog).findByRole("button", { name: "Send to Lớp Toán 9" }),
    );
    const retry = await within(dialog).findByRole("button", {
      name: "Retry sending to Lớp Toán 9",
    });
    expect(retry).toHaveAccessibleDescription(
      "Could not forward. Try again. 1 of 5 sent.",
    );
    expect(api.posts.map((post) => post.content)).toEqual(["Bài 1", "Bài 2"]);
    // The note stays editable between attempts but is bound to the first.
    expect(note).not.toHaveAttribute("readonly");

    fireEvent.click(retry);
    await within(dialog).findByRole("button", { name: "Sent to Lớp Toán 9" });
    expect(api.posts.map((post) => post.content)).toEqual([
      "Bài 1",
      "Bài 2",
      "Bài 2",
      "Bài 3",
      "Bài 4",
      "Các em xem lại nhé",
    ]);
    // Bài 1 is never sent again; Bài 2 is replayed with the same key.
    expect(api.posts[2]?.client_message_id).toBe(
      api.posts[1]?.client_message_id,
    );
    expect(new Set(api.posts.map((post) => post.client_message_id)).size).toBe(
      5,
    );
    expect(dialog).toHaveTextContent("Forwarded 4 messages to Lớp Toán 9.");

    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(onClose).toHaveBeenCalledWith({ delivered: 1 });
  });

  it("locks the note while sending and skips an empty note", async () => {
    const api = forwardFetch();
    const { dialog } = renderDialog(
      [item(1, "Bài 1"), item(2, "Bài 2")],
      api.mock,
    );
    const note = within(dialog).getByRole("textbox", {
      name: "Accompanying note",
    });
    fireEvent.change(note, { target: { value: "   " } });
    fireEvent.click(
      await within(dialog).findByRole("button", { name: "Send to Lớp Toán 9" }),
    );
    expect(note).toHaveAttribute("readonly");
    await within(dialog).findByRole("button", { name: "Sent to Lớp Toán 9" });
    expect(note).not.toHaveAttribute("readonly");
    expect(api.posts.map((post) => post.content)).toEqual(["Bài 1", "Bài 2"]);
  });

  it("keeps the one-message preview and reports nothing delivered when closed early", async () => {
    const api = forwardFetch();
    const { dialog, onClose } = renderDialog([item(1, "Bài 1")], api.mock, 2);
    const preview = within(dialog).getByRole("figure");
    expect(preview).toHaveTextContent("Message from Trần Minh Anh");
    expect(preview).toHaveTextContent("Bài 1");
    expect(preview).toHaveTextContent("Skipped 2 messages");
    expect(within(preview).queryByRole("list")).toBeNull();
    await within(dialog).findByText("Lớp Toán 9");
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledWith({ delivered: 0 }));
    expect(api.posts).toEqual([]);
  });
});
