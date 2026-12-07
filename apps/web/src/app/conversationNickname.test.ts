import { APIRequestError, type Conversation } from "@tutorhub/api-client";
import { describe, expect, it } from "vitest";
import {
  conversationDisplayTitle,
  conversationOriginalTitle,
  conversationSearchText,
  nicknameChange,
  nicknameErrorKey,
  nicknameLength,
} from "./conversationNickname";
import {
  foldSearchText,
  matchesConversationQuery,
} from "./conversationPreferences";

// MSG-NICKNAME-01: the viewer-private nickname of a direct conversation.
const direct: Pick<
  Conversation,
  "kind" | "participants" | "title" | "viewer_nickname"
> = {
  kind: "direct",
  participants: [],
  title: "Nguyen Thi My",
};

function problem(status: number, code?: string) {
  return new APIRequestError(status, {
    code,
    status,
    title: "Problem",
    type: "about:blank",
  });
}

describe("MSG-NICKNAME-01 nickname helpers", () => {
  it("shows the nickname of a direct chat and keeps the real name", () => {
    expect(conversationDisplayTitle(direct)).toBe("Nguyen Thi My");
    expect(conversationOriginalTitle(direct)).toBeNull();

    const named = { ...direct, viewer_nickname: "Cô My" };
    expect(conversationDisplayTitle(named)).toBe("Cô My");
    expect(conversationOriginalTitle(named)).toBe("Nguyen Thi My");
    expect(conversationSearchText(named)).toBe("Cô My Nguyen Thi My");
  });

  it("never applies a nickname to a class or room conversation", () => {
    const classChat = {
      ...direct,
      kind: "class" as const,
      title: "Kiến trúc máy tính",
      viewer_nickname: "Lớp A",
    };
    expect(conversationDisplayTitle(classChat)).toBe("Kiến trúc máy tính");
    expect(conversationOriginalTitle(classChat)).toBeNull();
    expect(conversationSearchText(classChat)).toBe("Kiến trúc máy tính");
  });

  it("finds a conversation by its nickname or its real name", () => {
    const named = { ...direct, viewer_nickname: "Cô My" };
    expect(matchesConversationQuery(named, foldSearchText("co my"))).toBe(true);
    expect(matchesConversationQuery(named, foldSearchText("nguyen"))).toBe(
      true,
    );
    expect(matchesConversationQuery(direct, foldSearchText("co my"))).toBe(
      false,
    );
  });

  it("counts code points of the trimmed value, like the server", () => {
    expect(nicknameLength("  Cô My  ")).toBe(5);
    expect(nicknameLength("👩‍🏫")).toBe(3);
  });

  it("works out what saving sends: set, clear or nothing", () => {
    expect(nicknameChange("  Cô My ", direct)).toBe("Cô My");
    expect(nicknameChange("", direct)).toBeUndefined();
    expect(nicknameChange("Nguyen Thi My", direct)).toBeUndefined();

    const named = { ...direct, viewer_nickname: "Cô My" };
    expect(nicknameChange("Cô My", named)).toBeUndefined();
    expect(nicknameChange("   ", named)).toBeNull();
    expect(nicknameChange("Nguyen Thi My", named)).toBeNull();
    expect(nicknameChange("Cô Mỹ", named)).toBe("Cô Mỹ");
  });

  it("explains each server answer", () => {
    expect(nicknameErrorKey(problem(429, "quota_exceeded"))).toBe(
      "conversationInfo.nicknameRateLimited",
    );
    expect(nicknameErrorKey(problem(403, "feature_disabled"))).toBe(
      "conversations.cardErrorFeatureOff",
    );
    expect(nicknameErrorKey(problem(503))).toBe(
      "conversations.cardErrorFeatureOff",
    );
    expect(
      nicknameErrorKey(problem(409, "conversation_nickname_direct_only")),
    ).toBe("conversationInfo.nicknameDirectOnly");
    expect(nicknameErrorKey(problem(400, "conversation_invalid"))).toBe(
      "conversationInfo.nicknameInvalid",
    );
    expect(nicknameErrorKey(problem(403))).toBe(
      "conversations.cardErrorForbidden",
    );
    expect(nicknameErrorKey(problem(404))).toBe(
      "conversationInfo.nicknameUnavailable",
    );
    expect(nicknameErrorKey(new Error("offline"))).toBe(
      "conversationInfo.nicknameSaveFailed",
    );
  });
});
