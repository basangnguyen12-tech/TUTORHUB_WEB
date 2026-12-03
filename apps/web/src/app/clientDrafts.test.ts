import { afterEach, describe, expect, it } from "vitest";
import { availableTenantCapabilities } from "../test/tenantCapabilities";
import {
  clearClientDrafts,
  lavieComposerDraftMaxCharacters,
  readLavieComposerDraft,
  removeLavieComposerDraft,
  writeLavieComposerDraft,
  readTenantFeatureControlDraft,
  removeTenantFeatureControlDraft,
  writeTenantFeatureControlDraft,
  type TenantFeatureControlDraft,
} from "./clientDrafts";

const scope = {
  actorID: "be85eb92-0f18-4163-85ba-50e4d343d632",
  tenantID: "4b18543a-74de-419f-9fe8-d0c3dfc991eb",
};

function draft(): TenantFeatureControlDraft {
  const capabilities = availableTenantCapabilities(scope.tenantID);
  return {
    base: { tenantID: scope.tenantID, version: capabilities.version },
    features: Object.fromEntries(
      Object.entries(capabilities.features).map(([key, value]) => [
        key,
        value.configured_enabled ?? value.enabled,
      ]),
    ) as TenantFeatureControlDraft["features"],
    quotas: Object.fromEntries(
      Object.entries(capabilities.quotas).map(([key, value]) => [
        key,
        String(value.configured_limit ?? value.limit),
      ]),
    ) as TenantFeatureControlDraft["quotas"],
  };
}

describe("principal-bound client drafts", () => {
  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it("round-trips a bounded feature-control draft only in the exact scope", () => {
    const value = draft();
    value.quotas.message_sends_per_hour = "6000";

    expect(writeTenantFeatureControlDraft(scope, value, 1_000)).toBe(true);
    expect(readTenantFeatureControlDraft(scope, 1_001)).toEqual(value);
    expect(
      readTenantFeatureControlDraft({ ...scope, actorID: crypto.randomUUID() }),
    ).toBeNull();
    expect(
      readTenantFeatureControlDraft({
        ...scope,
        tenantID: crypto.randomUUID(),
      }),
    ).toBeNull();
  });

  it("ignores a legacy localStorage draft and removes its pre-Lavie sessionStorage copy", () => {
    expect(writeTenantFeatureControlDraft(scope, draft(), 1000)).toBe(true);
    const key = sessionStorage.key(0)!;
    const legacy = JSON.parse(sessionStorage.getItem(key)!) as {
      value: {
        features: Record<string, boolean>;
        quotas: Record<string, string>;
      };
    };
    delete legacy.value.features.lavie_ai;
    delete legacy.value.features.lavie_student_full_solutions;
    delete legacy.value.quotas.lavie_runs_per_member_per_day;
    delete legacy.value.quotas.lavie_deep_runs_per_member_per_day;
    delete legacy.value.quotas.lavie_tokens_per_tenant_per_month;
    const serialized = JSON.stringify(legacy);
    sessionStorage.removeItem(key);
    localStorage.setItem(key, serialized);
    expect(readTenantFeatureControlDraft(scope, 1001)).toBeNull();

    sessionStorage.setItem(key, serialized);
    expect(readTenantFeatureControlDraft(scope, 1001)).toBeNull();
    expect(sessionStorage.getItem(key)).toBeNull();
  });

  it.each([
    "lavie_voice",
    "lavie_voice_minutes_per_member_per_day",
    "lavie_image_generation",
    "lavie_images_per_member_per_day",
  ])("drops a draft missing %s", (key) => {
    expect(writeTenantFeatureControlDraft(scope, draft(), 1000)).toBe(true);
    const storageKey = sessionStorage.key(0)!;
    const envelope = JSON.parse(sessionStorage.getItem(storageKey)!) as {
      value: {
        features: Record<string, boolean>;
        quotas: Record<string, string>;
      };
    };
    delete envelope.value.features[key];
    delete envelope.value.quotas[key];
    sessionStorage.setItem(storageKey, JSON.stringify(envelope));
    expect(readTenantFeatureControlDraft(scope, 1001)).toBeNull();
    expect(sessionStorage.getItem(storageKey)).toBeNull();
  });

  it("deletes expired and malformed records without throwing", () => {
    expect(writeTenantFeatureControlDraft(scope, draft(), 1_000)).toBe(true);
    expect(
      readTenantFeatureControlDraft(scope, 1_000 + 8 * 60 * 60 * 1000 + 1),
    ).toBeNull();
    expect(sessionStorage.length).toBe(0);

    sessionStorage.setItem(
      "tutorhub:draft:v1:tenant_feature_controls:broken",
      "not-json",
    );
    expect(() => clearClientDrafts()).not.toThrow();
    expect(sessionStorage.length).toBe(0);
  });

  it("removes one draft or every TutorHub draft without touching other state", () => {
    expect(writeTenantFeatureControlDraft(scope, draft())).toBe(true);
    sessionStorage.setItem("another-product", "keep");
    removeTenantFeatureControlDraft(scope);
    expect(readTenantFeatureControlDraft(scope)).toBeNull();

    expect(writeTenantFeatureControlDraft(scope, draft())).toBe(true);
    clearClientDrafts();
    expect(readTenantFeatureControlDraft(scope)).toBeNull();
    expect(sessionStorage.getItem("another-product")).toBe("keep");
  });
});

describe("LAVIE-01B composer drafts", () => {
  const lavieScope = { ...scope, threadKey: "new" };

  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it("keeps the draft per principal, workspace and thread in sessionStorage only", () => {
    expect(writeLavieComposerDraft(lavieScope, "Giải giúp em bài 3")).toBe(
      true,
    );
    expect(readLavieComposerDraft(lavieScope)).toBe("Giải giúp em bài 3");
    expect(
      readLavieComposerDraft({ ...lavieScope, threadKey: "another-thread" }),
    ).toBeNull();
    expect(
      readLavieComposerDraft({ ...lavieScope, actorID: "someone-else" }),
    ).toBeNull();
    expect(
      readLavieComposerDraft({ ...lavieScope, tenantID: "another-tenant" }),
    ).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it("removes the draft when emptied, on send and on sign-out", () => {
    writeLavieComposerDraft(lavieScope, "nháp");
    writeLavieComposerDraft(lavieScope, "");
    expect(readLavieComposerDraft(lavieScope)).toBeNull();

    writeLavieComposerDraft(lavieScope, "nháp");
    removeLavieComposerDraft(lavieScope);
    expect(readLavieComposerDraft(lavieScope)).toBeNull();

    writeLavieComposerDraft(lavieScope, "nháp");
    clearClientDrafts();
    expect(sessionStorage.length).toBe(0);
  });

  it("expires drafts and refuses tampered or oversized ones", () => {
    const start = Date.UTC(2026, 11, 2);
    writeLavieComposerDraft(lavieScope, "cũ", start);
    expect(
      readLavieComposerDraft(lavieScope, start + 9 * 60 * 60 * 1000),
    ).toBeNull();
    expect(sessionStorage.length).toBe(0);

    expect(
      writeLavieComposerDraft(
        lavieScope,
        "a".repeat(lavieComposerDraftMaxCharacters + 1),
      ),
    ).toBe(false);
    expect(
      writeLavieComposerDraft(
        lavieScope,
        "ệ".repeat(lavieComposerDraftMaxCharacters),
      ),
    ).toBe(true);

    const key = sessionStorage.key(0) ?? "";
    sessionStorage.setItem(key, JSON.stringify({ kind: "lavie_composer" }));
    expect(readLavieComposerDraft(lavieScope)).toBeNull();
    expect(sessionStorage.getItem(key)).toBeNull();
  });
});
