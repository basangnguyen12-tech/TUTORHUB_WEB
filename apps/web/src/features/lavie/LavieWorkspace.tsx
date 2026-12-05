import type {
  LavieClass,
  LavieMistake,
  LavieThread,
} from "@tutorhub/api-client";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  IconButton,
  Skeleton,
  SkeletonGroup,
} from "@tutorhub/ui";
import {
  ArrowLeft,
  ClipboardPen,
  Layers,
  School,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { useI18n } from "../../app/i18n";
import { useSession } from "../../app/session";
import { useTenantCapabilities } from "../../app/tenantCapabilities";
import { SidebarToggleIcon } from "../../components/SidebarToggleIcon";
import {
  LavieArtifactPanelContext,
  type LavieArtifactPanelControl,
  type LavieArtifactSelection,
  type LavieArtifactTab,
} from "./lavieArtifactContext";
import {
  hasLaviePreview,
  latestVersion,
  mergeLavieArtifacts,
  syncSelectionToPath,
} from "./lavieArtifactModel";
import {
  LavieChat,
  type LavieClassesState,
  type LaviePracticeRequest,
} from "./LavieChat";
import {
  LavieShareContext,
  type LavieShareControl,
  type LavieShareSource,
} from "./lavieClassContext";
import { useLavieClasses } from "./lavieClassQueries";
import type { LavieShared } from "./lavieShareModel";
import { LAVIE_PATH } from "./lavieAccess";
import {
  getLavieRunArtifacts,
  useLavieRunArtifacts,
  useLavieRunShape,
  useMediaQuery,
} from "./lavieHooks";
import { useLavieMemories, useLavieMistakeDue } from "./lavieLearningQueries";
import {
  useLavieThread,
  useLavieThreadArtifacts,
  useLavieUsage,
} from "./lavieQueries";
import { lavieRunStore, resetLavieRunsOutside } from "./lavieRunController";
import type { LavieSearchAction } from "./lavieSearchModel";
import { LavieSidebarRail, LavieThreadSidebar } from "./LavieThreadSidebar";
import "./lavie.css";

// LAVIE-03B: the panel (toolbar, sandbox, exports) is its own chunk.
const LavieArtifactPanel = lazy(() => import("./LavieArtifactPanel"));
// LAVIE-04B: class policy (staff) and sharing open in their own chunks.
const LavieClassPolicyDialog = lazy(() => import("./LavieClassPolicyDialog"));
const LavieShareDialog = lazy(() => import("./LavieShareDialog"));
// LAVIE-07B: the learning memory and the mistake notebook, on demand.
const LavieMemoryDialog = lazy(() => import("./LavieMemoryDialog"));
const LavieMistakeNotebookDialog = lazy(
  () => import("./LavieMistakeNotebookDialog"),
);
// LAVIE-SEARCH-01: the search palette loads on first open and resets per tenant.
const LavieSearchDialog = lazy(() =>
  import("./LavieSearchDialog").then((module) => ({
    default: module.LavieSearchDialog,
  })),
);

/** UI-only flag (no user data): the history column was collapsed. */
export const LAVIE_HISTORY_STORAGE_KEY = "tutorhub.lavie.history";

function readHistoryCollapsed() {
  try {
    return (
      window.localStorage.getItem(LAVIE_HISTORY_STORAGE_KEY) === "collapsed"
    );
  } catch {
    return false;
  }
}

function writeHistoryCollapsed(collapsed: boolean) {
  try {
    if (collapsed)
      window.localStorage.setItem(LAVIE_HISTORY_STORAGE_KEY, "collapsed");
    else window.localStorage.removeItem(LAVIE_HISTORY_STORAGE_KEY);
  } catch {
    // Storage can be unavailable; the column simply opens next time.
  }
}

interface PanelState extends LavieArtifactSelection {
  /** The thread the panel belongs to; another thread never shows it. */
  threadID: string;
}

/**
 * LAVIE-01B workspace (lazy chunk): a collapsible history column and the
 * chat. At ≤ 768px the history becomes a left drawer (focus trapped, closes
 * with Escape) and the Messages page shows this pane alone with a back link.
 *
 * LAVIE-03B adds the Artifacts panel on the right: ~45–50% (≥ 380px) above
 * 1366px; from 769px to 1366px the history column steps aside while it is
 * open (the saved choice is left alone); at ≤ 768px it is a full-screen
 * drawer.
 */
export function LavieWorkspace() {
  const { t } = useI18n();
  const { threadId } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const session = useSession();
  const currentUser = session.currentUser;
  const tenantID = currentUser?.active_tenant?.id ?? "";
  const userID = currentUser?.user.id ?? "";
  const role = currentUser?.active_tenant?.role;
  const capabilities = useTenantCapabilities(tenantID, Boolean(tenantID));
  const detail = useLavieThread(tenantID, threadId);
  const shape = useLavieRunShape();
  const narrow = useMediaQuery("(max-width: 768px)");
  const compact = useMediaQuery("(max-width: 1366px)");
  const historyID = useId();
  const panelID = useId();
  const panelHeadingID = useId();
  const [collapsed, setCollapsed] = useState(readHistoryCollapsed);
  const [historyForced, setHistoryForced] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [focusRequest, setFocusRequest] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const [panel, setPanel] = useState<PanelState | null>(null);
  const [panelTab, setPanelTab] = useState<LavieArtifactTab>("preview");
  const heading = useRef<HTMLHeadingElement>(null);
  const focusHeadingNext = useRef(false);
  const drawerToggle = useRef<HTMLButtonElement>(null);
  // LAVIE-SIDEBAR-02: the column collapses into an icon rail from its own
  // top button and reopens from the rail's; focus follows to whichever
  // button remains.
  const collapseButton = useRef<HTMLButtonElement>(null);
  const expandButton = useRef<HTMLButtonElement>(null);
  const focusToggleNext = useRef<"collapse" | "expand" | null>(null);
  // LAVIE-SEARCH-01: the search panel (sidebar row, rail icon or Ctrl/⌘ K)
  // and the element focus returns to when it closes.
  const [searchState, setSearchState] = useState<{
    open: boolean;
    tenantID: string;
  }>({ open: false, tenantID: "" });
  const [searchOpener, setSearchOpener] = useState<HTMLElement | null>(null);
  const searchMounted = Boolean(tenantID) && searchState.tenantID === tenantID;
  const searchOpen = searchMounted && searchState.open;
  const artifactsToggle = useRef<HTMLButtonElement>(null);
  const panelOpener = useRef<HTMLElement | null>(null);
  const restorePanelFocus = useRef(false);
  const autoOpen = useRef({ opened: new Set<string>(), follow: "" });
  // Closing the drawer by navigating hands focus to the heading or composer.
  const drawerNavigated = useRef(false);

  // LAVIE-04B: the user's classes; `?class=<id>` picks one for a new chat
  // and `&policy=1` opens that class's Lavie policy (staff only).
  const classesQuery = useLavieClasses(tenantID, Boolean(tenantID));
  const classItems = classesQuery.data?.items;
  const refetchClasses = classesQuery.refetch;
  const classesState = useMemo<LavieClassesState>(
    () => ({
      failed: classesQuery.isError,
      items: classItems,
      loading: classesQuery.isPending && Boolean(tenantID),
      retry: () => void refetchClasses(),
    }),
    [
      classItems,
      classesQuery.isError,
      classesQuery.isPending,
      refetchClasses,
      tenantID,
    ],
  );
  const classParam = threadId ? null : searchParams.get("class");
  const paramClass =
    classParam && classItems
      ? (classItems.find((item) => item.class_id === classParam) ?? null)
      : null;
  const newChatClassID = classParam
    ? classItems
      ? (paramClass?.class_id ?? null)
      : classParam
    : null;
  const classMissing = Boolean(classParam && classItems && !paramClass);
  const changeNewChatClass = useCallback(
    (classID: string | null) =>
      setSearchParams(classID ? { class: classID } : {}, { replace: true }),
    [setSearchParams],
  );
  const threadClassID = threadId
    ? (detail.data?.thread.class_id ?? null)
    : null;
  const threadClassTitle = threadId
    ? (detail.data?.thread.class_title ?? null)
    : null;
  const headerClass: LavieClass | null = threadId
    ? threadClassID
      ? (classItems?.find((item) => item.class_id === threadClassID) ?? null)
      : null
    : paramClass;
  const [policy, setPolicy] = useState<{
    classroom: LavieClass;
    opener: HTMLElement | null;
  } | null>(null);
  const policyFromLink =
    searchParams.get("policy") === "1" && paramClass?.role === "staff"
      ? { classroom: paramClass, opener: null }
      : null;
  const shownPolicy = policy ?? policyFromLink;
  const closePolicy = useCallback(() => {
    setPolicy(null);
    if (searchParams.has("policy")) {
      const next = new URLSearchParams(searchParams);
      next.delete("policy");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const [share, setShare] = useState<{
    source: LavieShareSource;
    opener: HTMLElement | null;
  } | null>(null);
  const shareControl = useMemo<LavieShareControl>(
    () => ({ open: (source, opener) => setShare({ opener, source }) }),
    [setShare],
  );
  const [shared, setShared] = useState<LavieShared | null>(null);

  // LAVIE-07B: 🧠 memory, 📓 notebook and "🎓 practise with the tutor".
  const memories = useLavieMemories(tenantID);
  const due = useLavieMistakeDue(tenantID);
  const usage = useLavieUsage(tenantID);
  const [memoryOpener, setMemoryOpener] = useState<{
    opener: HTMLElement | null;
  } | null>(null);
  const [notebook, setNotebook] = useState<{
    opener: HTMLElement | null;
    focusID: string | null;
  } | null>(null);
  const [practice, setPractice] = useState<LaviePracticeRequest | null>(null);
  const practiceCount = useRef(0);
  const examLockUsage = usage.data?.active_exam_lock;
  const practiceLocked =
    examLockUsage?.mode === "locked" && examLockUsage.remaining_seconds > 0
      ? t("lavie.practiceLockedExam", { class: examLockUsage.class_title })
      : null;
  useEffect(() => {
    if (!shared) return undefined;
    const timer = window.setTimeout(() => setShared(null), 10_000);
    return () => window.clearTimeout(timer);
  }, [shared]);

  const threadArtifacts = useLavieThreadArtifacts(tenantID, threadId);
  const runArtifacts = useLavieRunArtifacts();
  const artifacts = useMemo(
    () =>
      threadId
        ? mergeLavieArtifacts(
            threadArtifacts.data?.items,
            runArtifacts?.threadID === threadId ? runArtifacts : null,
          )
        : [],
    [runArtifacts, threadArtifacts.data?.items, threadId],
  );
  const pathIDs = useMemo(
    () => new Set((detail.data?.messages ?? []).map((message) => message.id)),
    [detail.data?.messages],
  );

  // Another branch (‹ n/m ›): show its own version, or close.
  const leafID = detail.data?.thread.current_leaf_message_id ?? null;
  const [seenLeaf, setSeenLeaf] = useState(leafID);
  if (seenLeaf !== leafID) {
    setSeenLeaf(leafID);
    if (panel && panel.threadID === threadId && detail.data) {
      const next = syncSelectionToPath(panel, artifacts, pathIDs);
      if (next !== panel) setPanel(next);
    }
  }

  const shownPanel =
    panel && threadId && panel.threadID === threadId ? panel : null;
  const panelOpen = shownPanel !== null;

  useEffect(() => {
    resetLavieRunsOutside(tenantID, userID);
  }, [tenantID, userID]);

  useEffect(() => {
    if (!focusHeadingNext.current) return;
    focusHeadingNext.current = false;
    heading.current?.focus();
  }, [threadId]);

  // Focus goes back to the card or button that opened the panel.
  useEffect(() => {
    if (panelOpen || !restorePanelFocus.current) return;
    restorePanelFocus.current = false;
    const opener = panelOpener.current;
    panelOpener.current = null;
    (opener?.isConnected ? opener : artifactsToggle.current)?.focus();
  }, [panelOpen]);

  // A version Lavie starts writing in the open thread opens the panel on
  // its source; once it completes (and can be previewed) the preview shows.
  useEffect(() => {
    if (narrow || !threadId) return undefined;
    const check = () => {
      const view = getLavieRunArtifacts();
      if (!view || view.threadID !== threadId) return;
      const state = autoOpen.current;
      for (const artifact of view.artifacts) {
        const id = `${view.runKey}:${artifact.artifactID}@${artifact.version}`;
        const previewable =
          artifact.valid === true && hasLaviePreview(artifact.type);
        if (!state.opened.has(id) && view.active) {
          state.opened.add(id);
          state.follow = id;
          setPanel({
            threadID: threadId,
            artifactID: artifact.artifactID,
            version: artifact.version,
          });
          setPanelTab(
            artifact.status === "complete" && previewable
              ? "preview"
              : "source",
          );
        } else if (state.follow === id && artifact.status === "complete") {
          state.follow = "";
          if (previewable) setPanelTab("preview");
        }
      }
    };
    return lavieRunStore.subscribe(check);
  }, [narrow, threadId]);

  const announce = useCallback((text: string) => setAnnouncement(text), []);

  const showArtifact = useCallback(
    (selection: LavieArtifactSelection, opener: HTMLElement | null) => {
      if (!threadId) return;
      autoOpen.current.follow = "";
      panelOpener.current = opener;
      setPanel({ threadID: threadId, ...selection });
      setPanelTab("preview");
    },
    [threadId],
  );

  const closePanel = useCallback(() => {
    autoOpen.current.follow = "";
    restorePanelFocus.current = true;
    setPanel(null);
    setHistoryForced(false);
  }, []);

  const selectArtifact = useCallback(
    (selection: LavieArtifactSelection) => {
      if (!threadId) return;
      autoOpen.current.follow = "";
      setPanel({ threadID: threadId, ...selection });
    },
    [threadId],
  );

  const panelControl = useMemo<LavieArtifactPanelControl>(
    () => ({
      panelID,
      shown: shownPanel
        ? { artifactID: shownPanel.artifactID, version: shownPanel.version }
        : null,
      show: showArtifact,
    }),
    [panelID, shownPanel, showArtifact],
  );

  const newChat = useCallback(() => {
    drawerNavigated.current = true;
    setDrawerOpen(false);
    navigate(LAVIE_PATH);
    setFocusRequest((count) => count + 1);
  }, [navigate]);

  const openedThread = useCallback(() => {
    focusHeadingNext.current = true;
    drawerNavigated.current = true;
    setDrawerOpen(false);
  }, []);

  // 769–1366px: the history steps aside while the panel is open.
  const autoCollapsed =
    !narrow && compact && panelOpen && !collapsed && !historyForced;
  const historyOpen = !narrow && !collapsed && !autoCollapsed;

  useEffect(() => {
    const next = focusToggleNext.current;
    if (!next) return;
    focusToggleNext.current = null;
    if (next === "collapse" && historyOpen) collapseButton.current?.focus();
    if (next === "expand" && !historyOpen) expandButton.current?.focus();
  }, [historyOpen]);

  const toggleHistory = () => {
    focusToggleNext.current = historyOpen ? "expand" : "collapse";
    if (autoCollapsed) {
      setHistoryForced(true);
      return;
    }
    if (historyForced && compact && panelOpen) {
      setHistoryForced(false);
      return;
    }
    const next = !collapsed;
    setCollapsed(next);
    writeHistoryCollapsed(next);
  };

  const toggleArtifacts = () => {
    if (panelOpen) {
      closePanel();
      return;
    }
    const newest = artifacts[artifacts.length - 1];
    if (!newest) return;
    showArtifact(
      { artifactID: newest.artifactID, version: latestVersion(newest) },
      artifactsToggle.current,
    );
  };

  const selectedClassSpace = useCallback(() => {
    drawerNavigated.current = true;
    setDrawerOpen(false);
    setFocusRequest((count) => count + 1);
  }, []);

  const runTitle =
    shape && threadId && shape.threadID === threadId ? shape.title : null;
  const title = threadId
    ? detail.data?.thread.title.trim() || runTitle || t("lavie.untitled")
    : t("lavie.newChat");

  /** From the drawer, the dialog returns focus to the header toggle. */
  const fromHistory = (opener: HTMLElement) => {
    if (!narrow) return opener;
    drawerNavigated.current = true;
    setDrawerOpen(false);
    return drawerToggle.current;
  };
  const openNotebook = (focusID: string | null, opener: HTMLElement | null) =>
    setNotebook({ focusID, opener });

  const openSearch = (opener: HTMLElement | null) => {
    setSearchOpener(opener);
    setSearchState({ open: true, tenantID });
  };

  // Ctrl/⌘ K opens the search panel (Claude, ChatGPT), unless another
  // dialog holds the keyboard.
  useEffect(() => {
    const handleKey = (event: globalThis.KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        event.altKey ||
        event.shiftKey ||
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== "k"
      )
        return;
      if (document.querySelector(".th-dialog-content")) return;
      event.preventDefault();
      const focused = document.activeElement;
      setSearchOpener(
        focused instanceof HTMLElement && focused !== document.body
          ? focused
          : null,
      );
      setSearchState({ open: true, tenantID });
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [tenantID]);

  const openSearchThread = (thread: LavieThread) => {
    if (thread.id === threadId) {
      heading.current?.focus();
      return;
    }
    focusHeadingNext.current = true;
    navigate(`${LAVIE_PATH}/${thread.id}`);
  };
  const openSearchClass = (classroom: LavieClass) => {
    navigate(`${LAVIE_PATH}?class=${encodeURIComponent(classroom.class_id)}`);
    setFocusRequest((count) => count + 1);
  };
  const searchAction = (action: LavieSearchAction) => {
    if (action === "new-chat") newChat();
    else if (action === "notebook") openNotebook(null, searchOpener);
    else setMemoryOpener({ opener: searchOpener });
  };
  const practiceMistake = (mistake: LavieMistake) => {
    setNotebook(null);
    const classID =
      mistake.class_id &&
      classItems?.some((item) => item.class_id === mistake.class_id)
        ? mistake.class_id
        : null;
    practiceCount.current += 1;
    setPractice({
      key: practiceCount.current,
      text: t("lavie.practicePrompt", {
        mistake: mistake.mistake_summary,
        topic: mistake.topic,
      }),
    });
    navigate(
      classID
        ? `${LAVIE_PATH}?class=${encodeURIComponent(classID)}`
        : LAVIE_PATH,
    );
  };
  const handledPractice = useCallback(
    (key: number) =>
      setPractice((current) => (current?.key === key ? null : current)),
    [],
  );

  const renderSidebar = (variant: "column" | "drawer") => (
    <LavieThreadSidebar
      activeThreadID={threadId}
      announce={announce}
      classes={{
        failed: classesState.failed,
        items: classesState.items,
        loading: classesState.loading,
        onSelect: selectedClassSpace,
        retry: classesState.retry,
        selectedID: threadId ? null : newChatClassID,
        threadClassID,
      }}
      collapse={
        variant === "column"
          ? { controlsID: historyID, onCollapse: () => toggleHistory() }
          : undefined
      }
      collapseRef={variant === "column" ? collapseButton : undefined}
      learning={{
        dueCount: due.data ?? null,
        memoryEnabled: memories.data?.enabled ?? null,
        onOpenMemory: (opener) =>
          setMemoryOpener({ opener: fromHistory(opener) }),
        onOpenNotebook: (opener) => openNotebook(null, fromHistory(opener)),
      }}
      onNavigate={openedThread}
      onNewChat={newChat}
      onSearch={(opener) => openSearch(fromHistory(opener))}
      tenantID={tenantID}
    />
  );

  const panelFallback = (
    <div className="lavie-artifact-panel__state">
      <SkeletonGroup label={t("lavie.artifactLoading")}>
        <Skeleton height={28} width="50%" />
        <Skeleton height={220} />
      </SkeletonGroup>
    </div>
  );
  const panelBody =
    shownPanel && threadId ? (
      <Suspense fallback={panelFallback}>
        <LavieArtifactPanel
          announce={announce}
          artifacts={artifacts}
          headingID={panelHeadingID}
          onClose={closePanel}
          onSelect={selectArtifact}
          onTabChange={setPanelTab}
          selection={shownPanel}
          tab={panelTab}
          tenantID={tenantID}
          threadID={threadId}
          variant={narrow ? "drawer" : "column"}
        />
      </Suspense>
    ) : null;

  return (
    <LavieShareContext value={shareControl}>
      <LavieArtifactPanelContext value={panelControl}>
        <div
          className="conversation-detail-panel lavie-workspace"
          data-artifacts={panelOpen && !narrow ? "open" : "closed"}
          data-history={historyOpen ? "open" : "closed"}
          data-rail={!narrow && !historyOpen ? "true" : undefined}
        >
          {/* LAVIE-SIDEBAR-02: above 768px the column is always there, as
              the full sidebar or as its icon rail (same id: the toggles
              control it either way). */}
          {historyOpen && (
            <aside
              className="lavie-workspace__history"
              data-state="open"
              id={historyID}
            >
              {renderSidebar("column")}
            </aside>
          )}
          {!narrow && !historyOpen && (
            <aside
              className="lavie-workspace__history"
              data-state="rail"
              id={historyID}
            >
              <LavieSidebarRail
                controlsID={historyID}
                expandRef={expandButton}
                // Never in the drawer: focus returns to the rail button.
                learning={{
                  dueCount: due.data ?? null,
                  memoryEnabled: memories.data?.enabled ?? null,
                  onOpenMemory: (opener) => setMemoryOpener({ opener }),
                  onOpenNotebook: (opener) => openNotebook(null, opener),
                }}
                onExpand={() => toggleHistory()}
                onNewChat={newChat}
                onSearch={openSearch}
              />
            </aside>
          )}
          <div className="lavie-chat">
            {/* LAVIE-UI-REDESIGN-01: a borderless header. A new chat shows no
                visible title (the heading stays for screen readers); a
                conversation shows its title and class. The sidebar toggle
                and new chat live in the column or its rail; here only on a
                phone, at the rail's 18px size (LAVIE-SIDEBAR-02). */}
            <header
              className="lavie-chat__header"
              data-thread={threadId ? "true" : undefined}
            >
              <Link
                className="conversation-detail-panel__back lavie-chat__back"
                to="/app/messages"
              >
                <ArrowLeft aria-hidden="true" />
                <span>{t("conversations.backToList")}</span>
              </Link>
              {narrow && (
                <>
                  <IconButton
                    aria-expanded={drawerOpen}
                    aria-haspopup="dialog"
                    className="lavie-chat__icon"
                    label={t("lavie.historyOpenDrawer")}
                    onClick={() => {
                      drawerNavigated.current = false;
                      setDrawerOpen(true);
                    }}
                    ref={drawerToggle}
                    size="sm"
                  >
                    <SidebarToggleIcon side="right" />
                  </IconButton>
                  <IconButton
                    className="lavie-chat__icon"
                    label={t("lavie.newChat")}
                    onClick={newChat}
                    size="sm"
                  >
                    <ClipboardPen />
                  </IconButton>
                </>
              )}
              <div className="lavie-chat__identity">
                <h2
                  className={
                    threadId
                      ? "lavie-chat__title"
                      : "lavie-chat__title visually-hidden"
                  }
                  ref={heading}
                  tabIndex={-1}
                >
                  {title}
                </h2>
                {threadClassTitle && (
                  <span
                    className="lavie-chat__class"
                    title={t("lavie.threadClass", { class: threadClassTitle })}
                  >
                    <School aria-hidden="true" />
                    <span className="visually-hidden">
                      {t("lavie.threadClass", { class: threadClassTitle })}
                    </span>
                    <span aria-hidden="true" className="lavie-chat__class-name">
                      {threadClassTitle}
                    </span>
                  </span>
                )}
              </div>
              {headerClass?.role === "staff" && (
                <button
                  aria-haspopup="dialog"
                  className="lavie-pill lavie-chat__policy"
                  onClick={(event) =>
                    setPolicy({
                      classroom: headerClass,
                      opener: event.currentTarget,
                    })
                  }
                  title={t("lavie.policyButtonHint", {
                    class: headerClass.class_title,
                  })}
                  type="button"
                >
                  <ShieldCheck aria-hidden="true" />
                  <span>{t("lavie.policyButton")}</span>
                </button>
              )}
              {threadId && artifacts.length > 0 && (
                <button
                  aria-controls={panelOpen && !narrow ? panelID : undefined}
                  aria-expanded={panelOpen}
                  aria-haspopup={narrow ? "dialog" : undefined}
                  className="lavie-pill lavie-chat__artifacts"
                  data-count={artifacts.length}
                  onClick={toggleArtifacts}
                  ref={artifactsToggle}
                  type="button"
                >
                  <Layers aria-hidden="true" />
                  <span>{t("lavie.artifactsTitle")}</span>
                  <span className="lavie-chat__artifacts-count">
                    {artifacts.length}
                  </span>
                </button>
              )}
            </header>
            <LavieChat
              announce={announce}
              announcement={announcement}
              classMissing={classMissing}
              classes={classesState}
              displayName={currentUser?.user.display_name ?? ""}
              features={capabilities.data?.features}
              focusRequest={focusRequest}
              newChatClassID={newChatClassID}
              onNewChat={newChat}
              onNewChatClassChange={changeNewChatClass}
              onOpenNotebook={openNotebook}
              onPracticeHandled={handledPractice}
              practice={practice}
              role={role}
              tenantID={tenantID}
              threadID={threadId}
              userID={userID}
            />
          </div>
          {!narrow && panelBody && (
            <aside
              aria-labelledby={panelHeadingID}
              className="lavie-workspace__artifacts"
              id={panelID}
            >
              {panelBody}
            </aside>
          )}
          {narrow && (
            <Drawer onOpenChange={setDrawerOpen} open={drawerOpen}>
              <DrawerContent
                className="lavie-drawer"
                closeLabel={t("lavie.historyClose")}
                onCloseAutoFocus={(event) => {
                  // Opened from state (no Radix trigger): return focus by hand.
                  event.preventDefault();
                  if (!drawerNavigated.current) drawerToggle.current?.focus();
                  drawerNavigated.current = false;
                }}
                side="left"
              >
                <DrawerTitle className="lavie-drawer__title">
                  {t("lavie.historyTitle")}
                </DrawerTitle>
                <DrawerDescription className="visually-hidden">
                  {t("lavie.historyDescription")}
                </DrawerDescription>
                {renderSidebar("drawer")}
              </DrawerContent>
            </Drawer>
          )}
          {narrow && (
            <Drawer
              onOpenChange={(open) => {
                if (!open) closePanel();
              }}
              open={panelOpen}
            >
              <DrawerContent
                className="lavie-drawer lavie-artifact-drawer"
                closeLabel={t("lavie.artifactClose")}
                id={panelID}
                onCloseAutoFocus={(event) => {
                  // The workspace returns focus to the opener itself.
                  event.preventDefault();
                }}
                side="right"
              >
                <DrawerTitle className="visually-hidden">
                  {t("lavie.artifactsTitle")}
                </DrawerTitle>
                <DrawerDescription className="visually-hidden">
                  {t("lavie.artifactDrawerDescription")}
                </DrawerDescription>
                {panelBody}
              </DrawerContent>
            </Drawer>
          )}
          {shownPolicy && (
            <Suspense
              fallback={
                <span className="visually-hidden" role="status">
                  {t("lavie.policyLoading")}
                </span>
              }
            >
              <LavieClassPolicyDialog
                classroom={shownPolicy.classroom}
                onClose={closePolicy}
                returnFocus={shownPolicy.opener}
                tenantID={tenantID}
              />
            </Suspense>
          )}
          {share && (
            <Suspense
              fallback={
                <span className="visually-hidden" role="status">
                  {t("lavie.shareLoading")}
                </span>
              }
            >
              <LavieShareDialog
                classID={threadClassID}
                onClose={() => setShare(null)}
                onShared={(result) => {
                  setShared(result);
                  announce(t("lavie.shareDone", { title: result.title }));
                }}
                returnFocus={share.opener}
                source={share.source}
                tenantID={tenantID}
              />
            </Suspense>
          )}
          {memoryOpener && (
            <Suspense
              fallback={
                <span className="visually-hidden" role="status">
                  {t("lavie.memoryLoading")}
                </span>
              }
            >
              <LavieMemoryDialog
                onClose={() => setMemoryOpener(null)}
                returnFocus={memoryOpener.opener}
                tenantID={tenantID}
              />
            </Suspense>
          )}
          {searchMounted && (
            <Suspense
              fallback={
                <span className="visually-hidden" role="status">
                  {t("lavie.searchSearching")}
                </span>
              }
            >
              <LavieSearchDialog
                activeThreadID={threadId}
                classes={classItems}
                dueCount={due.data ?? null}
                key={tenantID}
                memoryEnabled={memories.data?.enabled ?? null}
                onAction={searchAction}
                onOpenChange={(open) =>
                  setSearchState((current) => ({ ...current, open }))
                }
                onOpenClass={openSearchClass}
                onOpenThread={openSearchThread}
                open={searchOpen}
                returnFocus={searchOpener}
                tenantID={tenantID}
              />
            </Suspense>
          )}
          {notebook && (
            <Suspense
              fallback={
                <span className="visually-hidden" role="status">
                  {t("lavie.notebookLoading")}
                </span>
              }
            >
              <LavieMistakeNotebookDialog
                focusMistakeID={notebook.focusID}
                onClose={() => setNotebook(null)}
                onPractice={practiceMistake}
                practiceLockedReason={practiceLocked}
                returnFocus={notebook.opener}
                tenantID={tenantID}
              />
            </Suspense>
          )}
          {shared && (
            <div className="lavie-toast">
              <p className="lavie-toast__text">
                {t("lavie.shareDone", { title: shared.title })}
              </p>
              <Link
                className="lavie-toast__link"
                to={`/app/messages/${shared.conversationID}`}
              >
                {t("lavie.shareOpen")}
              </Link>
              <button
                aria-label={t("lavie.dismiss")}
                className="lavie-action"
                onClick={() => setShared(null)}
                type="button"
              >
                <X aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </LavieArtifactPanelContext>
    </LavieShareContext>
  );
}
