import { describe, expect, it, vi } from "vitest";
import {
  createLavieMessageShare,
  getLavieClassPolicy,
  getLavieMessageShare,
  issueLavieClassDocumentView,
  listLavieClasses,
  listLavieClassDocuments,
  putLavieClassDocumentPages,
  updateLavieClassPolicy,
  type LavieClassPolicyUpdate,
  type LavieMessageShareRequest,
} from "./index";

const tenant = "00000000-0000-4000-a000-000000000001";
const classroom = "00000000-0000-4000-a000-000000000002";
const file = "00000000-0000-4000-a000-000000000003";
const message = "00000000-0000-4000-a000-000000000004";
const conversation = "00000000-0000-4000-a000-000000000005";
const csrf = "test-csrf-token";
const policy: LavieClassPolicyUpdate = {
  allow_full_solutions: false,
  exam_lock_mode: "hints_only",
  exam_lock_until: "2026-12-04T03:30:00Z",
  custom_instructions: "Give one hint",
};

function fixture(
  method: string,
  path: string,
  response: Response,
  expectedBody?: unknown,
) {
  const fetch = vi.fn(async (request: Request) => {
    expect(request.method).toBe(method);
    expect(new URL(request.url).pathname).toBe(
      `/api/v1/tenants/${tenant}/lavie/${path}`,
    );
    expect(request.credentials).toBe("include");
    expect(request.cache).toBe("no-store");
    expect(request.headers.get("X-Active-Tenant-ID")).toBe(tenant);
    expect(request.headers.get("X-CSRF-Token")).toBe(
      method === "GET" ? null : csrf,
    );
    if (expectedBody === undefined) {
      expect(request.body).toBeNull();
    } else {
      expect(await request.json()).toEqual(expectedBody);
    }
    return response;
  });
  return { baseUrl: "https://tutorhub.example", fetch };
}

describe("Lavie classroom SDK", () => {
  const classPath = `classes/${classroom}`;
  const filePath = `${classPath}/documents/${file}`;

  it("lists classes for the active tenant", async () => {
    const body = {
      items: [
        {
          class_id: classroom,
          class_title: "Math",
          class_code: "M11",
          role: "student",
          policy: {
            allow_full_solutions: true,
            exam_lock_mode: "off",
            exam_lock_until: null,
            version: 1,
          },
        },
      ],
    };
    const opts = fixture("GET", "classes", Response.json(body));
    expect(await listLavieClasses(tenant, opts)).toEqual(body);
  });

  it("reads the caller's policy projection", async () => {
    const body = {
      allow_full_solutions: true,
      exam_lock_mode: "off",
      exam_lock_until: null,
      version: 1,
    };
    const opts = fixture("GET", `${classPath}/policy`, Response.json(body));
    expect(await getLavieClassPolicy(tenant, classroom, opts)).toEqual(body);
  });

  it("replaces policy using a quoted If-Match version", async () => {
    const body = { ...policy, version: 8 };
    const opts = fixture(
      "PUT",
      `${classPath}/policy`,
      Response.json(body),
      policy,
    );
    expect(
      await updateLavieClassPolicy(tenant, classroom, policy, 7, csrf, opts),
    ).toEqual(body);
    expect(opts.fetch.mock.calls[0]![0].headers.get("If-Match")).toBe('"7"');
    await expect(
      updateLavieClassPolicy(tenant, classroom, policy, 0, csrf, opts),
    ).rejects.toThrow(TypeError);
    expect(opts.fetch).toHaveBeenCalledTimes(1);
  });

  it("lists verified class documents with their indexed page counts", async () => {
    const body = {
      items: [
        {
          file_id: file,
          display_name: "Bài.pdf",
          size_bytes: 800,
          page_count: 3,
          indexed_pages: 2,
          updated_at: "2026-12-03T03:30:00Z",
        },
      ],
    };
    const opts = fixture("GET", `${classPath}/documents`, Response.json(body));
    expect(await listLavieClassDocuments(tenant, classroom, opts)).toEqual(
      body,
    );
  });

  it("requests a view capability with CSRF", async () => {
    const body = {
      method: "GET",
      url: "https://storage.example/signed",
      expires_at: "2026-12-03T03:35:00Z",
      version_id: "v3",
      content_length_bytes: 800,
      sha256: "a".repeat(64),
      media_type: "application/pdf",
      page_count: 3,
      first_page_aspect: 1,
      active_content: false,
    };
    const opts = fixture(
      "POST",
      `${filePath}/view-capability`,
      Response.json(body),
    );
    expect(
      await issueLavieClassDocumentView(tenant, classroom, file, csrf, opts),
    ).toEqual(body);
  });

  it("puts a raw array of indexed pages and accepts an empty 204", async () => {
    const pages = [{ page_number: 1, text: "Hình học" }];
    const opts = fixture(
      "PUT",
      `${filePath}/pages`,
      new Response(null, { status: 204 }),
      pages,
    );
    await expect(
      putLavieClassDocumentPages(tenant, classroom, file, pages, csrf, opts),
    ).resolves.toBeUndefined();
    expect(opts.fetch).toHaveBeenCalledOnce();
  });

  const shared = {
    conversation_id: conversation,
    client_message_id: message,
    note: "Please check",
    pin_on_create: true,
  };
  it.each([
    [
      201,
      { ...shared, turn: { thread_id: classroom, assistant_message_id: file } },
    ],
    [
      200,
      {
        ...shared,
        artifact: { thread_id: classroom, artifact_id: file, version: 2 },
      },
    ],
  ] satisfies [number, LavieMessageShareRequest][])(
    "posts a share snapshot and accepts status %i",
    async (status, input) => {
      const body = {
        id: message,
        state: "active",
        lavie_share: {
          share_kind: "turn" in input ? "turn" : "artifact",
          title: "Bài",
          student_note: "Please check",
        },
      };
      const opts = fixture(
        "POST",
        "shares",
        Response.json(body, { status }),
        input,
      );
      expect(await createLavieMessageShare(tenant, input, csrf, opts)).toEqual(
        body,
      );
    },
  );

  it("reads an active shared snapshot and propagates a recalled message's 404", async () => {
    const path = `shares/${message}`;
    const detail = {
      share_kind: "turn",
      title: "Bài",
      student_note: "",
      mode: "tutor",
      question_text: "Why?",
      answer_text: "Try this",
    };
    expect(
      await getLavieMessageShare(
        tenant,
        message,
        fixture("GET", path, Response.json(detail)),
      ),
    ).toEqual(detail);
    const missing = fixture(
      "GET",
      path,
      Response.json({ code: "not_found" }, { status: 404 }),
    );
    await expect(
      getLavieMessageShare(tenant, message, missing),
    ).rejects.toMatchObject({ status: 404 });
  });
});
