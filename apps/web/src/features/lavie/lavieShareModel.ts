import type { Conversation } from "@tutorhub/api-client";
import { conversationSearchText } from "../../app/conversationNickname";
import { foldSearchText } from "../../app/conversationPreferences";

/** LAVIE-04B: where a shared Lavie card landed (for the success notice). */
export interface LavieShared {
  conversationID: string;
  title: string;
}

export interface LavieShareTarget {
  conversation: Conversation;
  /** The class conversation of the Lavie thread's class. */
  ownClass: boolean;
}

/** Direct and class conversations the user may post in; rooms never. */
export function lavieShareTargets(
  conversations: readonly Conversation[],
  classID: string | null,
  query: string,
): LavieShareTarget[] {
  const folded = foldSearchText(query.trim());
  const seen = new Set<string>();
  const targets: LavieShareTarget[] = [];
  for (const conversation of conversations) {
    if (seen.has(conversation.id)) continue;
    seen.add(conversation.id);
    if (conversation.kind !== "direct" && conversation.kind !== "class")
      continue;
    if (conversation.viewer_access.can_post_messages !== true) continue;
    if (
      folded &&
      !foldSearchText(conversationSearchText(conversation)).includes(folded)
    )
      continue;
    targets.push({
      conversation,
      ownClass:
        classID !== null &&
        conversation.kind === "class" &&
        conversation.class_id === classID,
    });
  }
  // The thread's own class first; otherwise the list keeps its order.
  return [
    ...targets.filter((target) => target.ownClass),
    ...targets.filter((target) => !target.ownClass),
  ];
}

/**
 * A shared answer is shown without its artifacts (they are shared one by
 * one): the server's `[[artifact:<key>@<v>]]` line becomes a short note.
 * LAVIE-06B: an AI picture is not shared either, so its own line
 * (`[[image:<id>]]`) becomes a note too instead of showing the raw token.
 * LAVIE-07B: a class action proposal (`[[action:<id>]]`) is never shared
 * (nor confirmable from a share): its line becomes a note as well.
 */
export function lavieSharedAnswerText(
  answer: string,
  omitted: string,
  imageOmitted: string,
  actionOmitted: string,
) {
  return answer
    .replace(
      /(^|\n)\[\[artifact:[A-Za-z0-9._-]{1,80}@[0-9]{1,6}\]\](?=\n|$)/g,
      (_match, before: string) => `${before}*${omitted}*`,
    )
    .replace(
      /(^|\n)\[\[image:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\]\](?=\n|$)/g,
      (_match, before: string) => `${before}*${imageOmitted}*`,
    )
    .replace(
      /(^|\n)\[\[action:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\]\](?=\n|$)/g,
      (_match, before: string) => `${before}*${actionOmitted}*`,
    );
}

/** Lower-case hex SHA-256 of the UTF-8 text (fails closed without Web Crypto). */
export async function sha256Hex(text: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error("web_crypto_unavailable");
  const digest = await subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
