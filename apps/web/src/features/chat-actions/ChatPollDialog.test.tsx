import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { APIRequestError, type PollEmbedInput } from "@tutorhub/api-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../app/i18n";
import { ChatPollDialog } from "./ChatPollDialog";

// MSG-SYNC-03 (ADR-0048 v2 D2–D8): Create poll with Zalo's ⚙️ settings.

function renderDialog(
  options: {
    canPin?: boolean;
    language?: "en" | "vi";
    onCreate?: (embed: PollEmbedInput) => Promise<void>;
  } = {},
) {
  const onCreate =
    options.onCreate ?? vi.fn<(embed: PollEmbedInput) => Promise<void>>();
  const onClose = vi.fn();
  render(
    <I18nProvider initialLanguage={options.language ?? "en"}>
      <ChatPollDialog
        canPin={options.canPin ?? false}
        describeError={() => "Generic failure"}
        onClose={onClose}
        onCreate={onCreate}
      />
    </I18nProvider>,
  );
  const dialog = screen.getByRole("dialog", {
    name: options.language === "vi" ? "Tạo bình chọn" : "Create poll",
  });
  return { dialog, onClose, onCreate };
}

function fillDraft(dialog: HTMLElement) {
  fireEvent.change(
    within(dialog).getByRole("textbox", { name: "Poll question" }),
    {
      target: { value: "Đi tham quan ở đâu?" },
    },
  );
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Option 1" }), {
    target: { value: "Đà Lạt" },
  });
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Option 2" }), {
    target: { value: "Vũng Tàu" },
  });
}

describe("ChatPollDialog recreate (MSG-SYNC-05B)", () => {
  afterEach(cleanup);

  it("pre-fills a recreated poll's question, options and settings, never its deadline or pin", async () => {
    const onCreate = vi.fn<(embed: PollEmbedInput) => Promise<void>>(
      async () => undefined,
    );
    render(
      <I18nProvider initialLanguage="en">
        <ChatPollDialog
          canPin
          describeError={() => "Generic failure"}
          initialDraft={{
            allowMemberOptions: true,
            allowMultiple: false,
            hideResultsUntilVoted: true,
            hideVoters: true,
            options: ["Đà Lạt", "Vũng Tàu", "Nha Trang"],
            question: "Đi tham quan ở đâu?",
          }}
          onClose={vi.fn()}
          onCreate={onCreate}
        />
      </I18nProvider>,
    );
    const dialog = screen.getByRole("dialog", { name: "Recreate poll" });
    const question = within(dialog).getByRole("textbox", {
      name: "Poll question",
    });
    expect(question).toHaveValue("Đi tham quan ở đâu?");
    expect(question).toHaveFocus();
    expect(
      ["Option 1", "Option 2", "Option 3"].map(
        (name) =>
          (within(dialog).getByRole("textbox", { name }) as HTMLInputElement)
            .value,
      ),
    ).toEqual(["Đà Lạt", "Vũng Tàu", "Nha Trang"]);
    const settings = within(dialog).getByRole("group", { name: "Settings" });
    expect(
      within(settings)
        .getAllByRole("switch")
        .map((item) => [
          item.closest("label")?.textContent,
          (item as HTMLInputElement).checked,
        ]),
    ).toEqual([
      ["Allow multiple answers", false],
      ["Hide voters", true],
      ["Hide results until people vote", true],
      ["Let members add options", true],
      ["Set a deadline", false],
      ["Pin to the top of the chat", false],
    ]);

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Create poll" }),
    );
    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
    expect(onCreate.mock.calls[0]?.[0]).toEqual({
      allow_member_options: true,
      allow_multiple: false,
      hide_results_until_voted: true,
      kind: "poll",
      options: ["Đà Lạt", "Vũng Tàu", "Nha Trang"],
      pin_on_create: false,
      question: "Đi tham quan ở đâu?",
      voter_visibility: "anonymous",
    });
  });

  it("keeps two option rows for a short draft and at most ten", () => {
    render(
      <I18nProvider initialLanguage="vi">
        <ChatPollDialog
          canPin={false}
          describeError={() => "Generic failure"}
          initialDraft={{
            allowMultiple: true,
            options: ["Có"],
            question: "Đi học bù?",
          }}
          onClose={vi.fn()}
          onCreate={vi.fn()}
        />
      </I18nProvider>,
    );
    const dialog = screen.getByRole("dialog", { name: "Tạo lại bình chọn" });
    expect(
      within(dialog).getByRole("textbox", { name: "Lựa chọn 2" }),
    ).toHaveValue("");
    expect(
      within(dialog).getByRole("button", { name: "Tạo bình chọn" }),
    ).toBeDisabled();
    cleanup();

    render(
      <I18nProvider initialLanguage="en">
        <ChatPollDialog
          canPin={false}
          describeError={() => "Generic failure"}
          initialDraft={{
            allowMultiple: true,
            options: Array.from({ length: 12 }, (_, index) => `P${index + 1}`),
            question: "Chọn ngày",
          }}
          onClose={vi.fn()}
          onCreate={vi.fn()}
        />
      </I18nProvider>,
    );
    const many = screen.getByRole("dialog", { name: "Recreate poll" });
    expect(
      within(many).getByRole("textbox", { name: "Option 10" }),
    ).toHaveValue("P10");
    expect(
      within(many).queryByRole("textbox", { name: "Option 11" }),
    ).toBeNull();
  });
});

describe("ChatPollDialog (MSG-SYNC-03)", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("opens with Zalo's defaults: multiple answers on, voters public, no pin switch without the right", () => {
    const { dialog } = renderDialog();
    const settings = within(dialog).getByRole("group", { name: "Settings" });
    const switches = within(settings).getAllByRole("switch");
    expect(
      switches.map((item) => [
        item.closest("label")?.textContent,
        (item as HTMLInputElement).checked,
      ]),
    ).toEqual([
      ["Allow multiple answers", true],
      ["Hide voters", false],
      ["Hide results until people vote", false],
      ["Let members add options", false],
      ["Set a deadline", false],
    ]);
    expect(
      within(dialog).queryByRole("switch", {
        name: "Pin to the top of the chat",
      }),
    ).not.toBeInTheDocument();
  });

  it("names the settings block in Vietnamese", () => {
    const { dialog } = renderDialog({ canPin: true, language: "vi" });
    const settings = within(dialog).getByRole("group", { name: "Thiết lập" });
    expect(
      within(settings)
        .getAllByRole("switch")
        .map((item) => item.closest("label")?.textContent),
    ).toEqual([
      "Chọn nhiều phương án",
      "Ẩn người bình chọn",
      "Ẩn kết quả khi chưa bình chọn",
      "Có thể thêm phương án",
      "Đặt thời hạn",
      "Ghim lên đầu trò chuyện",
    ]);
  });

  it("sends every setting in the poll embed, deadline frozen across retries", async () => {
    let attempt = 0;
    const sent: PollEmbedInput[] = [];
    const onCreate = vi.fn(async (embed: PollEmbedInput) => {
      sent.push(embed);
      attempt += 1;
      if (attempt === 1) throw new TypeError("offline");
    });
    const { dialog } = renderDialog({ canPin: true, onCreate });
    fillDraft(dialog);
    fireEvent.click(
      within(dialog).getByRole("switch", { name: "Hide voters" }),
    );
    const note = within(dialog).getByText(
      "No one, not even teachers, can see who chose what. This can't be changed after the poll is created.",
    );
    expect(
      within(dialog).getByRole("switch", { name: "Hide voters" }),
    ).toHaveAttribute("aria-describedby", note.id);
    fireEvent.click(
      within(dialog).getByRole("switch", {
        name: "Hide results until people vote",
      }),
    );
    fireEvent.click(
      within(dialog).getByRole("switch", { name: "Let members add options" }),
    );
    fireEvent.click(
      within(dialog).getByRole("switch", { name: "Set a deadline" }),
    );
    fireEvent.click(within(dialog).getByRole("radio", { name: "1 hour" }));
    fireEvent.click(
      within(dialog).getByRole("switch", {
        name: "Pin to the top of the chat",
      }),
    );
    const create = within(dialog).getByRole("button", { name: "Create poll" });
    const before = Date.now();
    fireEvent.click(create);
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Generic failure",
    );
    // The form keeps every field after a failure.
    expect(
      within(dialog).getByRole("textbox", { name: "Poll question" }),
    ).toHaveValue("Đi tham quan ở đâu?");
    fireEvent.click(create);
    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(2));
    expect(sent[0]).toEqual({
      kind: "poll",
      question: "Đi tham quan ở đâu?",
      options: ["Đà Lạt", "Vũng Tàu"],
      allow_multiple: true,
      voter_visibility: "anonymous",
      hide_results_until_voted: true,
      allow_member_options: true,
      closes_at: expect.any(String),
      pin_on_create: true,
    });
    const deadline = Date.parse(sent[0]?.closes_at ?? "");
    expect(deadline - before).toBeGreaterThanOrEqual(60 * 60 * 1000 - 1000);
    expect(deadline - before).toBeLessThanOrEqual(60 * 60 * 1000 + 5000);
    // The retry is the same request, so the server replays it.
    expect(sent[1]).toEqual(sent[0]);
  });

  it("checks a custom deadline between 5 minutes and 30 days", () => {
    const { dialog } = renderDialog();
    fillDraft(dialog);
    fireEvent.click(
      within(dialog).getByRole("switch", { name: "Set a deadline" }),
    );
    expect(within(dialog).getByRole("radio", { name: "1 day" })).toBeChecked();
    fireEvent.click(
      within(dialog).getByRole("radio", { name: "Pick a date and time" }),
    );
    const create = within(dialog).getByRole("button", { name: "Create poll" });
    expect(create).toBeDisabled();
    const field = within(dialog).getByLabelText("Ends at");
    expect(
      within(dialog).getByText("Between 5 minutes and 30 days from now."),
    ).toBeInTheDocument();
    const pad = (value: number) => String(value).padStart(2, "0");
    const local = (time: number) => {
      const date = new Date(time);
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
        date.getDate(),
      )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
    };
    fireEvent.change(field, { target: { value: local(Date.now() + 60_000) } });
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(
      within(dialog).getByText(
        "The deadline must be at least 5 minutes from now.",
      ),
    ).toBeInTheDocument();
    expect(create).toBeDisabled();
    fireEvent.change(field, {
      target: { value: local(Date.now() + 40 * 24 * 60 * 60 * 1000) },
    });
    expect(
      within(dialog).getByText("The deadline can be at most 30 days away."),
    ).toBeInTheDocument();
    fireEvent.change(field, {
      target: { value: local(Date.now() + 2 * 24 * 60 * 60 * 1000) },
    });
    expect(field).not.toHaveAttribute("aria-invalid");
    expect(create).toBeEnabled();
  });

  it("keeps the form and explains a full pin board (409 conversation_pin_limit_reached)", async () => {
    const onCreate = vi.fn(async () => {
      throw new APIRequestError(409, {
        code: "conversation_pin_limit_reached",
        status: 409,
        title: "Conflict",
        type: "about:blank",
      });
    });
    const { dialog } = renderDialog({ canPin: true, onCreate });
    fillDraft(dialog);
    fireEvent.click(
      within(dialog).getByRole("switch", {
        name: "Pin to the top of the chat",
      }),
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Create poll" }),
    );
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "There are already 10 pinned messages — unpin one and try again, or turn off Pin.",
    );
    expect(
      within(dialog).getByRole("switch", {
        name: "Pin to the top of the chat",
      }),
    ).toBeChecked();
    expect(
      within(dialog).getByRole("textbox", { name: "Option 2" }),
    ).toHaveValue("Vũng Tàu");
    expect(
      within(dialog).getByRole("button", { name: "Create poll" }),
    ).toBeEnabled();
  });
});
