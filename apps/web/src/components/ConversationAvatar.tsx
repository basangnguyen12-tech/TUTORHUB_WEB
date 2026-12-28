import type { Conversation } from "@tutorhub/api-client";
import { Users, Video } from "lucide-react";
import {
  defaultCoverTheme,
  type ClassCoverTheme,
} from "../app/classroomPreferences";
import { ClassCoverArt } from "./ClassCoverArt";
import { UserAvatar, type UserAvatarSize } from "./UserAvatar";

function cx(...values: (string | false | null | undefined)[]) {
  return values.filter(Boolean).join(" ");
}

/**
 * MSG-AVATAR-SEARCH-CLASSIN-01: a person is the shared Zalo-style default
 * avatar (no initials, no tone). It is decorative: the name always sits next
 * to it. `src` takes a profile photo once the API exposes one.
 */
export function PersonAvatar({
  className,
  size = "sm",
  src,
}: {
  className?: string;
  size?: UserAvatarSize;
  src?: string | null;
}) {
  return (
    <UserAvatar
      className={cx("conversation-person-avatar", className)}
      size={size}
      src={src}
    />
  );
}

/**
 * Conversation identity. Classes and rooms (including a standalone instant
 * class) are a ClassIn rounded-square cover with a green badge; a direct chat
 * is the other person's avatar. A conversation tied to a class uses that
 * class's cover, so the class and its rooms match; a standalone room gets a
 * stable cover from its media space (or its own) ID.
 */
export function ConversationAvatar({
  conversation,
  coverTheme,
  size = "md",
}: {
  conversation: Pick<
    Conversation,
    "class_id" | "id" | "kind" | "media_space_id"
  > & {
    peer_avatar_url?: string | null;
  };
  /** The class's chosen cover; only meaningful with a `class_id`. */
  coverTheme?: ClassCoverTheme;
  size?: "sm" | "md" | "lg";
}) {
  if (conversation.kind === "class" || conversation.kind === "room") {
    const theme =
      (conversation.class_id ? coverTheme : undefined) ??
      defaultCoverTheme(
        conversation.class_id ?? conversation.media_space_id ?? conversation.id,
      );
    return (
      <span
        aria-hidden="true"
        className={cx(
          "conversation-avatar",
          "conversation-avatar--cover",
          `conversation-avatar--${conversation.kind}`,
          `conversation-avatar--${size}`,
        )}
      >
        <ClassCoverArt theme={theme} />
        <span className="conversation-avatar__badge">
          {conversation.kind === "class" ? <Users /> : <Video />}
        </span>
      </span>
    );
  }
  return (
    <PersonAvatar
      className={cx("conversation-avatar", `conversation-avatar--${size}`)}
      size={size}
      src={conversation.peer_avatar_url}
    />
  );
}
