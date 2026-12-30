// Tệp ClassroomCodeTool.tsx là lớp vỏ tải lười cho công cụ Không gian mã nguồn cộng tác trong phòng học:
// nạp trình soạn CodeMirror 6 (chế độ 'Chung lớp' đồng bộ Yjs và 'Nháp của tôi') cùng bộ chạy Python/SQL cô lập trong trình duyệt.

import { Button } from "@tutorhub/ui";
import { RefreshCw } from "lucide-react";
import {
  Component,
  lazy,
  Suspense,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { useI18n } from "../../app/i18n";
import { ClassroomHeaderSlotContext } from "../media/ClassroomMediaShell";
import { CHAT_MAX_MESSAGE_CHARACTERS } from "../media/classroomChatMedia";
import type { CodePresenceRoster } from "./codePresence";
import type { ClassroomCodeSession } from "./codeSession";
import { ClassroomToolActionsContext } from "./toolActions";

export interface ClassroomCodeToolProps {
  readonly actorID: string;
  readonly chatCanPost: boolean;
  readonly classID?: string | null;
  readonly codeRoster?: CodePresenceRoster | null;
  readonly collaborationEnabled?: boolean;
  readonly displayName?: string;
  readonly enabled?: boolean;
  readonly isStaff?: boolean;
  readonly libraryEnabled?: boolean;
  readonly mediaSpaceID: string;
  readonly onSendToChat?: (text: string) => void;
  readonly session: ClassroomCodeSession;
  readonly tenantID: string;
}

// loadWorkspace tải gói mã nguồn của trình soạn thảo và bộ chạy mã khi người dùng mở công cụ Code trong phòng học.
function loadWorkspace() {
  return import("./LazyCodeWorkspace");
}

class CodeToolErrorBoundary extends Component<
  {
    children: ReactNode;
    fallback: (retry: () => void) => ReactNode;
    onRetry: () => void;
  },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render() {
    return this.state.failed
      ? this.props.fallback(this.props.onRetry)
      : this.props.children;
  }
}

// ClassroomCodeTool kiểm tra cờ tính năng của tổ chức và kết xuất không gian lập trình cộng tác kèm trạng thái tải/thử lại.
export function ClassroomCodeTool({
  enabled,
  ...props
}: ClassroomCodeToolProps) {
  const { t } = useI18n();
  const headerSlot = useContext(ClassroomHeaderSlotContext);
  const toolActions = useContext(ClassroomToolActionsContext);
  const [attempt, setAttempt] = useState(0);
  const [Workspace, setWorkspace] = useState(() => lazy(loadWorkspace));

  if (enabled === false) {
    return (
      <div className="classroom-code-state" role="status">
        <p className="classroom-code-state__title">
          {t("classroomTools.code.featureOff")}
        </p>
      </div>
    );
  }
  if (enabled === undefined) {
    return (
      <div className="classroom-code-state" role="status">
        <span aria-hidden="true" className="classroom-code-state__spinner" />
        <p>{t("classroomTools.code.loading")}</p>
      </div>
    );
  }
  if (!props.tenantID || !props.actorID || !props.mediaSpaceID) {
    return (
      <div className="classroom-code-state" role="alert">
        <p className="classroom-code-state__title">
          {t("classroomTools.code.forbiddenTitle")}
        </p>
        <p>{t("classroomTools.code.forbiddenDescription")}</p>
      </div>
    );
  }

  return (
    <CodeToolErrorBoundary
      fallback={(retry) => (
        <div className="classroom-code-state" role="alert">
          <p className="classroom-code-state__title">
            {t("classroomTools.code.loadErrorTitle")}
          </p>
          <p>{t("classroomTools.code.loadErrorDescription")}</p>
          <Button
            leadingIcon={<RefreshCw />}
            onClick={retry}
            variant="secondary"
          >
            {t("state.retry")}
          </Button>
        </div>
      )}
      key={attempt}
      onRetry={() => {
        setWorkspace(() => lazy(loadWorkspace));
        setAttempt((value) => value + 1);
      }}
    >
      <Suspense
        fallback={
          <div className="classroom-code-state" role="status">
            <span
              aria-hidden="true"
              className="classroom-code-state__spinner"
            />
            <p>{t("classroomTools.code.loading")}</p>
          </div>
        }
      >
        <Workspace
          {...props}
          chatMaxCharacters={CHAT_MAX_MESSAGE_CHARACTERS}
          headerSlot={headerSlot === null ? undefined : headerSlot.element}
          toolActions={toolActions}
        />
      </Suspense>
    </CodeToolErrorBoundary>
  );
}
