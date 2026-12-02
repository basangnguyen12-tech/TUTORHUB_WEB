import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  IconButton,
} from "@tutorhub/ui";
import { ArrowLeft, SquarePen } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useI18n } from "../../app/i18n";
import { useSession } from "../../app/session";
import { useTenantCapabilities } from "../../app/tenantCapabilities";
import { SidebarToggleIcon } from "../../components/SidebarToggleIcon";
import { LavieChat } from "./LavieChat";
import { LAVIE_PATH } from "./lavieAccess";
import { useLavieRunShape, useMediaQuery } from "./lavieHooks";
import { useLavieThread } from "./lavieQueries";
import { resetLavieRunsOutside } from "./lavieRunController";
import { LavieThreadSidebar } from "./LavieThreadSidebar";
import "./lavie.css";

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

/**
 * LAVIE-01B workspace (lazy chunk): a collapsible history column and the
 * chat. At ≤ 768px the history becomes a left drawer (focus trapped, closes
 * with Escape) and the Messages page shows this pane alone with a back link.
 */
export function LavieWorkspace() {
  const { t } = useI18n();
  const { threadId } = useParams();
  const navigate = useNavigate();
  const session = useSession();
  const currentUser = session.currentUser;
  const tenantID = currentUser?.active_tenant?.id ?? "";
  const userID = currentUser?.user.id ?? "";
  const role = currentUser?.active_tenant?.role;
  const capabilities = useTenantCapabilities(tenantID, Boolean(tenantID));
  const detail = useLavieThread(tenantID, threadId);
  const shape = useLavieRunShape();
  const narrow = useMediaQuery("(max-width: 768px)");
  const historyID = useId();
  const [collapsed, setCollapsed] = useState(readHistoryCollapsed);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [focusRequest, setFocusRequest] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const focusHeadingNext = useRef(false);
  const drawerToggle = useRef<HTMLButtonElement>(null);
  // Closing the drawer by navigating hands focus to the heading or composer.
  const drawerNavigated = useRef(false);

  useEffect(() => {
    resetLavieRunsOutside(tenantID, userID);
  }, [tenantID, userID]);

  useEffect(() => {
    if (!focusHeadingNext.current) return;
    focusHeadingNext.current = false;
    heading.current?.focus();
  }, [threadId]);

  const announce = useCallback((text: string) => setAnnouncement(text), []);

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

  const toggleHistory = () => {
    const next = !collapsed;
    setCollapsed(next);
    writeHistoryCollapsed(next);
  };

  const runTitle =
    shape && threadId && shape.threadID === threadId ? shape.title : null;
  const title = threadId
    ? detail.data?.thread.title.trim() || runTitle || t("lavie.untitled")
    : t("lavie.newChat");

  const sidebar = (
    <LavieThreadSidebar
      activeThreadID={threadId}
      announce={announce}
      onNavigate={openedThread}
      onNewChat={newChat}
      tenantID={tenantID}
    />
  );
  const historyOpen = !narrow && !collapsed;

  return (
    <div
      className="conversation-detail-panel lavie-workspace"
      data-history={historyOpen ? "open" : "closed"}
    >
      {historyOpen && (
        <aside className="lavie-workspace__history" id={historyID}>
          {sidebar}
        </aside>
      )}
      <div className="lavie-chat">
        <header className="lavie-chat__header">
          <Link
            className="conversation-detail-panel__back lavie-chat__back"
            to="/app/messages"
          >
            <ArrowLeft aria-hidden="true" />
            <span>{t("conversations.backToList")}</span>
          </Link>
          {narrow ? (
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
          ) : (
            <IconButton
              aria-controls={historyOpen ? historyID : undefined}
              aria-expanded={!collapsed}
              className="lavie-chat__icon"
              label={
                collapsed
                  ? t("lavie.historyExpand")
                  : t("lavie.historyCollapse")
              }
              onClick={toggleHistory}
              size="sm"
            >
              <SidebarToggleIcon side={collapsed ? "right" : "left"} />
            </IconButton>
          )}
          <div className="lavie-chat__identity">
            <h2 className="lavie-chat__title" ref={heading} tabIndex={-1}>
              {title}
            </h2>
            <span className="lavie-chat__badge">{t("lavie.entryTitle")}</span>
          </div>
          {!historyOpen && (
            <IconButton
              className="lavie-chat__icon"
              label={t("lavie.newChat")}
              onClick={newChat}
              size="sm"
            >
              <SquarePen />
            </IconButton>
          )}
        </header>
        <LavieChat
          announce={announce}
          announcement={announcement}
          displayName={currentUser?.user.display_name ?? ""}
          features={capabilities.data?.features}
          focusRequest={focusRequest}
          onNewChat={newChat}
          role={role}
          tenantID={tenantID}
          threadID={threadId}
          userID={userID}
        />
      </div>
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
            {sidebar}
          </DrawerContent>
        </Drawer>
      )}
    </div>
  );
}
