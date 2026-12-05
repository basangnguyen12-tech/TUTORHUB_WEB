import type { LavieClass, LavieThread } from "@tutorhub/api-client";
import { describe, expect, it } from "vitest";
import {
  foldSearchText,
  highlightParts,
  lavieSearchDate,
  lavieSearchSections,
  matchesSearch,
} from "./lavieSearchModel";

function thread(id: string, overrides: Partial<LavieThread> = {}): LavieThread {
  return {
    id,
    title: `Chat ${id}`,
    title_source: "auto",
    default_mode: "solve",
    pinned_at: null,
    current_leaf_message_id: null,
    last_message_at: "2026-12-05T08:00:00Z",
    created_at: "2026-12-05T08:00:00Z",
    updated_at: "2026-12-05T08:00:00Z",
    version: 1,
    ...overrides,
  };
}

function classroom(id: string, title: string, code: string): LavieClass {
  return {
    class_code: code,
    class_id: id,
    class_title: title,
    role: "student",
    policy: {
      allow_full_solutions: true,
      exam_lock_mode: "off",
      exam_lock_until: null,
      version: 1,
    },
  };
}

const actions = [
  { action: "new-chat" as const, label: "Cuộc trò chuyện mới" },
  { action: "notebook" as const, label: "Sổ lỗi sai" },
  { action: "memory" as const, label: "Bộ nhớ học tập" },
];

describe("LAVIE-SEARCH-01 matching", () => {
  it("folds case and Vietnamese marks, đ included", () => {
    expect(foldSearchText("Phương Trình BẬC Hai")).toBe("phuong trinh bac hai");
    expect(foldSearchText("Đạo hàm")).toBe("dao ham");
    expect(matchesSearch("Phương trình bậc hai", "bac hai")).toBe(true);
    expect(matchesSearch("Phương trình bậc hai", "  BẬC ")).toBe(true);
    expect(matchesSearch("Phương trình bậc hai", "tích phân")).toBe(false);
    expect(matchesSearch("Bất kỳ", "   ")).toBe(true);
  });

  it("highlights the match in the original spelling", () => {
    expect(highlightParts("Phương trình bậc hai", "bac")).toEqual([
      { match: false, text: "Phương trình " },
      { match: true, text: "bậc" },
      { match: false, text: " hai" },
    ]);
    expect(highlightParts("Đạo hàm", "dao")).toEqual([
      { match: true, text: "Đạo" },
      { match: false, text: " hàm" },
    ]);
    // Decomposed text keeps its combining marks inside the match.
    const decomposed = "bậc hai".normalize("NFD");
    const parts = highlightParts(decomposed, "bac");
    expect(parts[0]).toEqual({ match: true, text: "bậc".normalize("NFD") });
    expect(parts.map((part) => part.text).join("")).toBe(decomposed);
  });

  it("leaves text without a match whole", () => {
    expect(highlightParts("Hình học", "đại số")).toEqual([
      { match: false, text: "Hình học" },
    ]);
    expect(highlightParts("Hình học", "")).toEqual([
      { match: false, text: "Hình học" },
    ]);
  });
});

describe("LAVIE-SEARCH-01 dates", () => {
  const now = new Date(2026, 11, 6, 15, 30);
  const at = (days: number, hour = 9) =>
    new Date(2026, 11, 6 - days, hour, 5).toISOString();

  it("shows the time today, then yesterday, the weekday and the date", () => {
    expect(lavieSearchDate(at(0), now, "vi", "Hôm qua")).toBe("09:05");
    expect(lavieSearchDate(at(1), now, "vi", "Hôm qua")).toBe("Hôm qua");
    expect(lavieSearchDate(at(1), now, "en", "Yesterday")).toBe("Yesterday");
    expect(lavieSearchDate(at(3), now, "en", "Yesterday")).toBe("Thursday");
    expect(lavieSearchDate(at(10), now, "vi", "Hôm qua")).toBe("26/11");
    expect(lavieSearchDate(at(10), now, "en", "Yesterday")).toBe("Nov 26");
    expect(
      lavieSearchDate(new Date(2025, 2, 4).toISOString(), now, "vi", "Hôm qua"),
    ).toBe("4/3/2025");
    expect(lavieSearchDate("not a date", now, "vi", "Hôm qua")).toBe("");
  });
});

describe("LAVIE-SEARCH-01 sections", () => {
  const classes = [
    classroom("c1", "Kiến trúc máy tính", "KTMT"),
    classroom("c2", "Toán 10A", "TOAN10A"),
  ];

  it("lists recents, classes and actions in All, with See all past six", () => {
    const threads = Array.from({ length: 7 }, (_, index) =>
      thread(`t${index}`),
    );
    const sections = lavieSearchSections({
      actions,
      classes,
      moreThreads: false,
      tab: "all",
      term: "",
      threads,
    });
    expect(sections.map((section) => section.id)).toEqual([
      "recent",
      "classes",
      "actions",
    ]);
    const recent = sections[0]?.items ?? [];
    expect(recent).toHaveLength(7);
    expect(recent[6]).toEqual({ key: "more:chats", kind: "more" });
    expect(sections[2]?.items).toHaveLength(3);
  });

  it("matches classes by title or code and actions by label", () => {
    const sections = lavieSearchSections({
      actions,
      classes,
      moreThreads: false,
      tab: "all",
      term: "toan",
      threads: [],
    });
    expect(sections.map((section) => section.id)).toEqual(["classes"]);
    expect(sections[0]?.items[0]).toMatchObject({
      classroom: { class_id: "c2" },
      kind: "class",
    });
    const byCode = lavieSearchSections({
      actions,
      classes,
      moreThreads: false,
      tab: "classes",
      term: "ktmt",
      threads: [],
    });
    expect(byCode[0]?.items).toHaveLength(1);
    const notebook = lavieSearchSections({
      actions,
      classes,
      moreThreads: false,
      tab: "all",
      term: "so loi",
      threads: [],
    });
    expect(notebook[0]).toMatchObject({
      id: "actions",
      items: [{ action: "notebook", kind: "action" }],
    });
  });

  it("splits Chats into pinned and recent, and shows results when searching", () => {
    const threads = [
      thread("p", { pinned_at: "2026-12-01T00:00:00Z" }),
      thread("r"),
    ];
    const browsing = lavieSearchSections({
      actions,
      classes,
      moreThreads: true,
      tab: "chats",
      term: "",
      threads,
    });
    expect(browsing.map((section) => section.id)).toEqual(["pinned", "recent"]);
    // No See all row inside the Chats tab: it loads more as it scrolls.
    expect(
      browsing.flatMap((section) => section.items).map((item) => item.kind),
    ).toEqual(["thread", "thread"]);
    const searching = lavieSearchSections({
      actions,
      classes,
      moreThreads: false,
      tab: "chats",
      term: "chat",
      threads,
    });
    expect(searching.map((section) => section.id)).toEqual(["chats"]);
    expect(searching[0]?.items).toHaveLength(2);
  });
});
