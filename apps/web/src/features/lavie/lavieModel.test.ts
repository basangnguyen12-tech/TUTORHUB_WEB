import type { LavieMessage, LavieThread } from "@tutorhub/api-client";
import { describe, expect, it } from "vitest";
import { availableTenantCapabilities } from "../../test/tenantCapabilities";
import {
  branchPosition,
  buildLavieTurns,
  dayPart,
  deepAllowance,
  defaultLavieMode,
  formatCountdown,
  groupLavieThreads,
  isSolveLocked,
  lastAssistantID,
  pathBefore,
  resolveLavieMode,
} from "./lavieModel";
import { createLavieRunState, type LavieRunShape } from "./lavieRunStore";

function message(id: string, role: "user" | "assistant"): LavieMessage {
  return {
    id,
    parent_message_id: null,
    role,
    status: "complete",
    mode: "tutor",
    model_alias: "standard",
    content: id,
    created_at: "2026-12-02T08:00:00Z",
    sibling_ids: [id],
  };
}

const path = [
  message("u1", "user"),
  message("a1", "assistant"),
  message("u2", "user"),
  message("a2", "assistant"),
];

function shape(overrides: Partial<LavieRunShape>): LavieRunShape {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- shape only
  const { lastSeq, reasoning, text, ...rest } = createLavieRunState({
    action: "send",
    basePathIDs: path.map((item) => item.id),
    clientThreadID: null,
    key: "run",
    mode: "tutor",
    scope: "t:u",
    threadID: "thread",
    userText: "Câu mới",
  });
  return { ...rest, ...overrides };
}

describe("modes", () => {
  const features = availableTenantCapabilities("tenant").features;

  it("starts students in Tutor and staff in Full solution", () => {
    expect(defaultLavieMode("student")).toBe("tutor");
    expect(defaultLavieMode("teacher")).toBe("solve");
    expect(defaultLavieMode("org_admin")).toBe("solve");
    expect(defaultLavieMode("guest")).toBe("tutor");
  });

  it("locks Full solution only for students when the workspace turns it off", () => {
    const off = {
      ...features,
      lavie_student_full_solutions: {
        configured_enabled: false,
        enabled: false,
      },
    };
    expect(isSolveLocked("student", off)).toBe(true);
    expect(isSolveLocked("teacher", off)).toBe(false);
    expect(isSolveLocked("student", features)).toBe(false);
    expect(resolveLavieMode("solve", "tutor", true, null)).toBe("tutor");
  });

  it("falls back from Deep when no deep runs are left", () => {
    const usage = {
      runs: { used: 1, limit: 50 },
      deep_runs: { used: 5, limit: 5 },
      voice_seconds: { used: 0, limit: 600 },
      images_out: { used: 0, limit: 5 },
      reset_at: "2026-12-03T00:00:00+07:00",
    };
    expect(deepAllowance(usage)).toEqual({ limit: 5, remaining: 0 });
    expect(resolveLavieMode("deep", "solve", false, deepAllowance(usage))).toBe(
      "solve",
    );
    expect(resolveLavieMode("deep", "tutor", false, null)).toBe("deep");
  });
});

describe("buildLavieTurns", () => {
  it("shows the saved path when nothing runs", () => {
    expect(buildLavieTurns(path, null)).toHaveLength(4);
  });

  it("lays a new question and its streaming answer after the base path", () => {
    const turns = buildLavieTurns(path, shape({ phase: "connecting" }));
    expect(turns.map((turn) => turn.type)).toEqual([
      "message",
      "message",
      "message",
      "message",
      "pending-user",
      "run",
    ]);
  });

  it("branches an edit from before the edited question", () => {
    const turns = buildLavieTurns(
      path,
      shape({
        action: "edit",
        basePathIDs: pathBefore(path, "u2"),
        phase: "streaming",
        userMessage: message("u2b", "user"),
      }),
    );
    expect(
      turns.map((turn) =>
        turn.type === "message" ? turn.message.id : turn.type,
      ),
    ).toEqual(["u1", "a1", "u2b", "run"]);
  });

  it("regenerates under the same question without repeating it", () => {
    const turns = buildLavieTurns(
      path,
      shape({
        action: "regenerate",
        basePathIDs: pathBefore(path, "a2"),
        phase: "streaming",
      }),
    );
    expect(
      turns.map((turn) =>
        turn.type === "message" ? turn.message.id : turn.type,
      ),
    ).toEqual(["u1", "a1", "u2", "run"]);
  });

  it("hands over to the saved path once the answer is cached", () => {
    const saved = [...path, message("u3", "user"), message("a3", "assistant")];
    expect(
      buildLavieTurns(
        saved,
        shape({ assistantMessageID: "a3", phase: "complete" }),
      ),
    ).toHaveLength(6);
  });
});

describe("path helpers", () => {
  it("finds the answer to continue from and the branch position", () => {
    expect(lastAssistantID(path)).toBe("a2");
    expect(lastAssistantID([])).toBeUndefined();
    expect(
      branchPosition({ ...message("b", "assistant"), sibling_ids: ["a", "b"] }),
    ).toEqual({ index: 2, total: 2 });
  });
});

describe("groupLavieThreads", () => {
  function thread(id: string, last: string, pinned = false): LavieThread {
    return {
      id,
      title: id,
      title_source: "auto",
      default_mode: "tutor",
      pinned_at: pinned ? "2026-11-01T00:00:00Z" : null,
      current_leaf_message_id: null,
      last_message_at: last,
      created_at: last,
      updated_at: last,
      version: 1,
    };
  }

  it("puts pinned chats first, then one recents list in server order", () => {
    const groups = groupLavieThreads([
      thread("today", new Date(2026, 11, 2, 9).toISOString()),
      thread("pin", new Date(2026, 0, 1).toISOString(), true),
      thread("week", new Date(2026, 10, 28).toISOString()),
      thread("old", new Date(2026, 9, 1).toISOString()),
    ]);
    expect(
      groups.map((group) => [
        group.group,
        group.threads.map((item) => item.id),
      ]),
    ).toEqual([
      ["pinned", ["pin"]],
      ["recent", ["today", "week", "old"]],
    ]);
  });

  it("leaves out an empty pinned group", () => {
    const groups = groupLavieThreads([
      thread("a", new Date(2026, 11, 2).toISOString()),
    ]);
    expect(groups.map((group) => group.group)).toEqual(["recent"]);
  });
});

describe("formatting", () => {
  it("formats countdowns and day parts", () => {
    expect(formatCountdown(65)).toBe("1:05");
    expect(formatCountdown(3_725)).toBe("1:02:05");
    expect(formatCountdown(-3)).toBe("0:00");
    expect(dayPart(8)).toBe("morning");
    expect(dayPart(14)).toBe("afternoon");
    expect(dayPart(21)).toBe("evening");
  });
});
