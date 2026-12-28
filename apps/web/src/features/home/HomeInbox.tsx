import type { Conversation } from "@tutorhub/api-client";
import { Bell, Check } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { defaultCoverTheme } from "../../app/classroomPreferences";
import { conversationDisplayTitle } from "../../app/conversationNickname";
import type { HomeMessageUnread } from "../../app/homeDashboard";
import { useI18n } from "../../app/i18n";
import { ClassCoverArt } from "../../components/ClassCoverArt";
import { MessagesIcon } from "../../components/SidebarNavIcons";
import { UserAvatar } from "../../components/UserAvatar";
import { HomeSection, RetryButton } from "./HomeParts";
import type { CoverFor } from "./HomeSchedule";

interface InboxSource<T> {
  data: T | undefined;
  error: boolean;
  loading: boolean;
  onRetry: () => void;
}

/**
 * Who is waiting for an answer, and whether there is news. Names and counts
 * only: this page is often on a shared screen, so no message text.
 */
export function HomeInbox({
  coverFor,
  messages,
  notifications,
}: {
  coverFor: CoverFor;
  messages: InboxSource<HomeMessageUnread>;
  notifications: InboxSource<{ capped: boolean; count: number }>;
}) {
  const { t } = useI18n();
  const waiting = messages.error ? [] : (messages.data?.waiting ?? []);
  return (
    <HomeSection
      link={
        <Link className="home-section__link" to="/app/messages">
          {t("home.openMessages")}
        </Link>
      }
      title={t("home.unread.title")}
    >
      <ul className="home-panel home-inbox">
        {waiting.length > 0 ? (
          waiting.map((conversation) => (
            <li className="home-row home-inbox__row" key={conversation.id}>
              <WaitingAvatar conversation={conversation} coverFor={coverFor} />
              <Link
                title={conversationDisplayTitle(conversation)}
                to={`/app/messages/${conversation.id}`}
              >
                {conversationDisplayTitle(conversation)}
              </Link>
              <UnreadCount
                capped={conversation.unread_count_capped}
                count={conversation.unread_count}
              />
            </li>
          ))
        ) : (
          <InboxChannel
            {...messages}
            icon={<MessagesIcon />}
            label={t("home.unread.messages")}
            to="/app/messages"
          />
        )}
        <InboxChannel
          {...notifications}
          icon={<Bell aria-hidden="true" />}
          label={t("home.unread.notifications")}
          to="/app/notifications"
        />
      </ul>
    </HomeSection>
  );
}

/** Classes and rooms wear their class's cover, people the shared avatar. */
function WaitingAvatar({
  conversation,
  coverFor,
}: {
  conversation: Conversation;
  coverFor: CoverFor;
}) {
  if (conversation.kind === "direct") {
    return (
      <UserAvatar
        className="home-inbox__avatar"
        src={conversation.peer_avatar_url}
      />
    );
  }
  const theme = conversation.class_id
    ? coverFor(conversation.class_id)
    : defaultCoverTheme(conversation.media_space_id ?? conversation.id);
  return <ClassCoverArt className="home-inbox__avatar" theme={theme} />;
}

function InboxChannel({
  data,
  error,
  icon,
  label,
  loading,
  onRetry,
  to,
}: InboxSource<{ capped: boolean; count: number }> & {
  icon: ReactNode;
  label: string;
  to: string;
}) {
  const { t } = useI18n();
  let state;
  if (loading) {
    state = (
      <span className="home-bone home-inbox__bone" role="status">
        <span className="sr-only">{t("home.loading")}</span>
      </span>
    );
  } else if (error) {
    state = <RetryButton label={label} onRetry={onRetry} />;
  } else if (data && data.count > 0) {
    state = <UnreadCount capped={data.capped} count={data.count} />;
  } else {
    state = (
      <span className="home-inbox__clear">
        <Check aria-hidden="true" />
        {t("home.unread.clear")}
      </span>
    );
  }
  return (
    <li className="home-row home-inbox__row">
      <span className="home-inbox__icon">{icon}</span>
      <Link aria-label={t("home.openModule", { module: label })} to={to}>
        {label}
      </Link>
      {state}
    </li>
  );
}

function UnreadCount({ capped, count }: { capped: boolean; count: number }) {
  const { t } = useI18n();
  return (
    <span className="home-count">
      <span aria-hidden="true">
        {count}
        {capped ? "+" : ""}
      </span>
      <span className="sr-only">{t("home.unread.count", { count })}</span>
    </span>
  );
}
