// Tệp ClassroomFilesTool.tsx là lớp vỏ tải lười cho công cụ Tài liệu & Trình chiếu PDF đồng bộ trong phòng học:
// nạp kho tài liệu lớp, trình đọc PDF.js, lớp chú thích Yjs và cầu nối cắt vùng tài liệu sang Bảng trắng.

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
import type { WhiteboardSnippetBridge } from "../collaboration/whiteboardSnippetBridge";
import { ClassroomHeaderSlotContext } from "../media/ClassroomMediaShell";
import type { CodePresenceRoster } from "./codePresence";
import type { ClassroomFilesSession } from "./filesSession";
import { FilesChatContext, type FilesChatActions } from "./filesChatContext";
import { ClassroomToolActionsContext } from "./toolActions";

export interface ClassroomFilesToolProps {
  readonly chatActions?: FilesChatActions;
  readonly actorID: string;
  readonly collaborationEnabled?: boolean;
  readonly displayName?: string;
  readonly enabled?: boolean;
  readonly mediaSpaceID: string;
  readonly presenceRoster?: CodePresenceRoster | null;
  readonly session: ClassroomFilesSession;
  readonly snippetBridge?: WhiteboardSnippetBridge;
  readonly tenantID: string;
  readonly whiteboardCanEdit?: boolean;
  readonly whiteboardEnabled?: boolean;
}

// loadViewer tải gói mã nguồn của kho tài liệu phòng học và trình chiếu PDF khi công cụ được kích hoạt.
function loadViewer() {
  return import("./LazyDocumentViewer");
}

class FilesToolErrorBoundary extends Component<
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

// ClassroomFilesTool kiểm tra quyền sử dụng công cụ Tài liệu của phòng học và kết xuất giao diện trình chiếu.
export function ClassroomFilesTool({
  chatActions,
  enabled,
  ...props
}: ClassroomFilesToolProps) {
  const { t } = useI18n();
  const headerSlot = useContext(ClassroomHeaderSlotContext);
  const toolActions = useContext(ClassroomToolActionsContext);
  const [attempt, setAttempt] = useState(0);
  const [Viewer, setViewer] = useState(() => lazy(loadViewer));

  if (enabled === false) {
    return (
      <div className="classroom-code-state" role="status">
        <p className="classroom-code-state__title">
          {t("classroomTools.files.featureOff")}
        </p>
        <p>{t("classroomTools.files.featureOffDescription")}</p>
      </div>
    );
  }
  if (enabled === undefined) {
    return (
      <div className="classroom-code-state" role="status">
        <span aria-hidden="true" className="classroom-code-state__spinner" />
        <p>{t("classroomTools.files.loading")}</p>
      </div>
    );
  }
  if (!props.tenantID || !props.actorID || !props.mediaSpaceID) {
    return (
      <div className="classroom-code-state" role="alert">
        <p className="classroom-code-state__title">
          {t("classroomTools.files.forbiddenTitle")}
        </p>
        <p>{t("classroomTools.files.forbiddenDescription")}</p>
      </div>
    );
  }

  return (
    <FilesToolErrorBoundary
      fallback={(retry) => (
        <div className="classroom-code-state" role="alert">
          <p className="classroom-code-state__title">
            {t("classroomTools.files.loadErrorTitle")}
          </p>
          <p>{t("classroomTools.files.loadErrorDescription")}</p>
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
        setViewer(() => lazy(loadViewer));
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
            <p>{t("classroomTools.files.loading")}</p>
          </div>
        }
      >
        <FilesChatContext.Provider value={chatActions ?? {}}>
          <Viewer
            {...props}
            headerSlot={headerSlot === null ? undefined : headerSlot.element}
            toolActions={toolActions}
          />
        </FilesChatContext.Provider>
      </Suspense>
    </FilesToolErrorBoundary>
  );
}
