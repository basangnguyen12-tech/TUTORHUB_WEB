import { describe, expect, it } from "vitest";
import * as api from "./index";

const tenant = "00000000-0000-4000-8000-000000000001";
const id = "00000000-0000-4000-8000-000000000002";
const csrf = "test-csrf";
const now = "2026-12-04T00:00:00Z";
const memory = { subject: "math", content: "Use short examples." } as const;
const mistake = {
  subject: "math",
  topic: "Fractions",
  prompt_summary: "Add",
  mistake_summary: "Added denominators",
  correction_hint: "Find a common denominator",
} as const;
const proposal = {
  id,
  kind: "class_announcement",
  target_class_id: tenant,
  payload: { content: "Review fractions" },
  message_offset: new TextEncoder().encode("Gợi ý").length,
  status: "pending",
  version: 1,
} as const;
const captured = {
  ...mistake,
  id,
  source_thread_id: tenant,
  source_message_id: id,
  mastery_level: 0,
  review_count: 0,
  next_review_at: now,
  archived: false,
  version: 1,
  created_at: now,
  updated_at: now,
};
const message: api.LavieMessage = {
  id,
  parent_message_id: null,
  role: "assistant",
  mode: "tutor",
  status: "complete",
  content: "Gợi ý\n[[action:" + id + "]]\n",
  created_at: now,
  model_alias: "fast",
  sibling_ids: [],
  skill_executions: [
    { skill: "list_my_classes", status: "completed", item_count: 1 },
  ],
  action_proposals: [proposal],
  captured_mistakes: [captured],
  follow_up_suggestions: ["Ví dụ khác?"],
};

function fixture(
  method: string,
  path: string,
  reply: unknown,
  input?: unknown,
  version?: number,
) {
  return {
    baseUrl: "https://tutorhub.example",
    fetch: async (r: Request) => {
      const url = new URL(r.url);
      expect(url.pathname + url.search).toBe(
        "/api/v1/tenants/" + tenant + "/lavie/" + path,
      );
      expect(r.method).toBe(method);
      expect(r.credentials).toBe("include");
      expect(r.cache).toBe("no-store");
      expect(r.headers.get("X-Active-Tenant-ID")).toBe(tenant);
      expect(r.headers.get("X-CSRF-Token")).toBe(
        method === "GET" ? null : csrf,
      );
      expect(r.headers.get("If-Match")).toBe(
        version ? '"' + version + '"' : null,
      );
      if (input === undefined) expect(r.body).toBeNull();
      else expect(await r.json()).toEqual(input);
      return reply === undefined
        ? new Response(null, { status: 204 })
        : Response.json(reply);
    },
  };
}
describe("Lavie private learning SDK", () => {
  it("reads and changes opt-in memory with versioned edits and soft deletion", async () => {
    const list = { enabled: false, version: 1, items: [] };
    const pref = { enabled: true };
    const item = {
      ...memory,
      id,
      enabled: true,
      created_at: now,
      updated_at: now,
      version: 1,
    };
    expect(
      await api.listLavieMemories(tenant, fixture("GET", "memories", list)),
    ).toEqual(list);
    await api.updateLavieMemoryPreferences(
      tenant,
      pref,
      1,
      csrf,
      fixture("PUT", "memories/preferences", list, pref, 1),
    );
    await api.createLavieMemory(
      tenant,
      memory,
      csrf,
      fixture("POST", "memories", item, memory),
    );
    await api.updateLavieMemory(
      tenant,
      id,
      pref,
      1,
      csrf,
      fixture("PATCH", "memories/" + id, item, pref, 1),
    );
    await api.hideLavieMemory(
      tenant,
      id,
      csrf,
      fixture("DELETE", "memories/" + id, undefined),
    );
    expect(
      await api.clearLavieMemories(
        tenant,
        csrf,
        fixture("POST", "memories/clear", { cleared_count: 2 }),
      ),
    ).toEqual({ cleared_count: 2 });
    await expect(
      api.updateLavieMemory(tenant, id, pref, 0, csrf),
    ).rejects.toThrow("version");
  });
  it("passes review filters, cursor, outcome and archive version", async () => {
    const review = { outcome: "good" } as const;
    const archive = { archived: true };
    const page = { items: [captured], due_count: 1 };
    expect(
      await api.listLavieMistakes(
        tenant,
        {
          due_only: true,
          archived: false,
          subject: "math",
          cursor: "next",
          limit: 5,
        },
        fixture(
          "GET",
          "mistakes?due_only=true&archived=false&subject=math&cursor=next&limit=5",
          page,
        ),
      ),
    ).toEqual(page);
    await api.createLavieMistake(
      tenant,
      mistake,
      csrf,
      fixture("POST", "mistakes", captured, mistake),
    );
    await api.reviewLavieMistake(
      tenant,
      id,
      review,
      csrf,
      fixture("POST", "mistakes/" + id + "/review", captured, review),
    );
    await api.updateLavieMistake(
      tenant,
      id,
      archive,
      2,
      csrf,
      fixture("PATCH", "mistakes/" + id, captured, archive, 2),
    );
    await api.hideLavieMistake(
      tenant,
      id,
      csrf,
      fixture("DELETE", "mistakes/" + id, undefined),
    );
  });
  it("confirms with or without edits, dismisses and validates the decision", async () => {
    const confirmed = {
      ...proposal,
      status: "confirmed",
      result_resource_id: tenant,
      decided_at: now,
    };
    for (const input of [{}, { payload: { content: "New text" } }]) {
      expect(
        await api.confirmLavieAction(
          tenant,
          id,
          input,
          csrf,
          fixture("POST", "actions/" + id + "/confirm", confirmed, input),
        ),
      ).toEqual(confirmed);
    }
    const dismissed = { ...proposal, status: "dismissed", decided_at: now };
    await api.dismissLavieAction(
      tenant,
      id,
      csrf,
      fixture("POST", "actions/" + id + "/dismiss", dismissed),
    );
    await expect(
      api.dismissLavieAction(
        tenant,
        id,
        csrf,
        fixture("POST", "actions/" + id + "/dismiss", confirmed),
      ),
    ).rejects.toThrow("Invalid Lavie action");
  });
  function reload(m: unknown) {
    return api.getLavieThread(
      tenant,
      id,
      fixture("GET", "threads/" + id, { messages: [m] }),
    );
  }
  async function stream(m: unknown) {
    const data = {
      status: "complete",
      finish_reason: "stop",
      assistant_message: m,
      usage: {
        input_tokens: 1,
        cached_input_tokens: 0,
        output_tokens: 2,
        reasoning_tokens: 0,
        cost_micros_usd: 1,
      },
    };
    const body = new Response(
      "event: run.completed\ndata: " + JSON.stringify(data) + "\n\n",
    ).body!;
    return (await api.readLavieStream(body).next())
      .value as api.LavieStreamEvent;
  }
  it("accepts UTF-8 action offsets and the same projections on completion and reload", async () => {
    expect(await stream(message)).toMatchObject({
      data: { assistant_message: message },
    });
    expect(await reload(message)).toEqual({ messages: [message] });
  });
  it.each([
    { action_proposals: [{ ...proposal, message_offset: "Gợi ý".length }] },
    { action_proposals: [proposal, proposal] },
    {
      action_proposals: [
        { ...proposal, payload: { question: "Q", options: ["A", "B"] } },
      ],
    },
    { action_proposals: [{ ...proposal, status: "confirmed" }] },
    {
      skill_executions: [
        {
          skill: "list_my_classes",
          status: "completed",
          item_count: 1,
          raw: "private",
        },
      ],
    },
    {
      skill_executions: [
        {
          skill: "list_upcoming_schedule",
          status: "completed",
          item_count: 21,
        },
      ],
    },
    { captured_mistakes: [{ ...captured, source_message_id: tenant }] },
    { captured_mistakes: [{ ...captured, mastery_level: 4 }] },
    { follow_up_suggestions: ["A", "B", "C", "D"] },
    { follow_up_suggestions: ["🧮".repeat(121)] },
    { status: "blocked" },
  ])("rejects invalid projections on SSE and reload", async (patch) => {
    const bad = { ...message, ...patch };
    await expect(stream(bad)).rejects.toThrow("Invalid Lavie event payload");
    await expect(reload(bad)).rejects.toThrow(
      "Invalid Lavie message projection",
    );
  });
});
