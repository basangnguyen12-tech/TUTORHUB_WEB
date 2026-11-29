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
  ActiveMessage,
  Conversation,
  ConversationPage,
} from "@tutorhub/api-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../app/i18n";
import RoomChatForwardDialog from "./RoomChatForwardDialog";

const tenantID = "4b18543a-74de-419f-9fe8-d0c3dfc991eb";
const roomConversationID = "9d2f5d7e-7c1a-4f4b-9a39-6c1f2a0e5b31";
const targetID = "e1f5c0de-5d2a-4a8f-9a57-3c0f0b6a1d11";
const actorID = "be85eb92-0f18-4163-85ba-50e4d343d632";

const source: ActiveMessage = {
  author: { display_name: "Minh Anh", user_id: "u-peer" },
  client_message_id: "20000000-0000-4000-8000-000000000001",
  content: "> Cô Mai: Câu hỏi cũ\n\nĐáp án câu 2 là 42",
  conversation_id: roomConversationID,
  created_at: "2026-08-03T09:00:00Z",
  id: "10000000-0000-4000-8000-000000000001",
  sequence: 1,
  state: "active",
  updated_at: "2026-08-03T09:00:00Z",
  version: 1,
};

const target: Conversation = {
  created_at: "2026-08-03T09:00:00Z",
  id: targetID,
  kind: "direct",
  participants: [],
  title: "Thu Hà",
  unread_count: 0,
  unread_count_capped: false,
  updated_at: "2026-08-03T09:00:00Z",
  viewer_access: { can_post_messages: true },
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    headers: {
      "Content-Type":
        status >= 400 ? "application/problem+json" : "application/json",
    },
    status,
  });
}

describe("RoomChatForwardDialog", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("forwards a room message without its quote in the dark room theme", async () => {
    const sends: Request[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (request: Request) => {
        const url = new URL(request.url);
        if (url.pathname.endsWith("/api/v1/auth/csrf")) {
          return jsonResponse({ csrf_token: "room-csrf" });
        }
        if (url.pathname === "/api/v1/conversations") {
          return jsonResponse({ items: [target] } satisfies ConversationPage);
        }
        if (url.pathname.endsWith(`/conversations/${targetID}/messages`)) {
          sends.push(request.clone());
          return jsonResponse(
            { ...source, conversation_id: targetID, id: "m-forwarded" },
            201,
          );
        }
        return jsonResponse({ status: 404, title: "Not Found" }, 404);
      }),
    );
    const onClose = vi.fn();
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
          <RoomChatForwardDialog
            actorID={actorID}
            message={source}
            onClose={onClose}
            returnFocus={vi.fn()}
            tenantID={tenantID}
          />
        </I18nProvider>
      </QueryClientProvider>,
    );

    const dialog = await screen.findByRole("dialog", { name: "Forward" });
    // The live room is always dark, so its portaled dialog follows it.
    expect(dialog).toHaveAttribute("data-theme", "dark");
    expect(dialog).toHaveTextContent("Message from Minh Anh");
    expect(dialog).toHaveTextContent("Đáp án câu 2 là 42");
    expect(dialog).not.toHaveTextContent("Câu hỏi cũ");

    fireEvent.click(
      await within(dialog).findByRole("button", { name: "Send to Thu Hà" }),
    );
    await within(dialog).findByRole("button", { name: "Sent to Thu Hà" });
    expect(sends).toHaveLength(1);
    await expect(sends[0]?.json()).resolves.toEqual({
      client_message_id: expect.any(String),
      content: "Đáp án câu 2 là 42",
    });

    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });
});
