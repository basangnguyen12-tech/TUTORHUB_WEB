import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type {
  LavieRunArtifactMeta,
  LavieRunArtifactsView,
} from "./lavieArtifactModel";
import { lavieRunStore } from "./lavieRunController";
import { isLavieRunActive, type LavieRunArtifact } from "./lavieRunStore";

export function useLavieRunShape() {
  return useSyncExternalStore(
    lavieRunStore.subscribe,
    lavieRunStore.getShape,
    () => null,
  );
}

/** Every frame of the run; only the answer being written uses this. */
export function useLavieRunSnapshot() {
  return useSyncExternalStore(
    lavieRunStore.subscribe,
    lavieRunStore.getSnapshot,
    () => null,
  );
}

let artifactsSignature = "";
let artifactsView: LavieRunArtifactsView | null = null;

function meta(artifact: LavieRunArtifact): LavieRunArtifactMeta {
  return {
    artifactID: artifact.artifactID,
    key: artifact.key,
    version: artifact.version,
    type: artifact.type,
    title: artifact.title,
    ...(artifact.language ? { language: artifact.language } : {}),
    status: artifact.status,
    valid: artifact.valid,
  };
}

/** Run artifacts without their source: stable while only deltas arrive. */
export function getLavieRunArtifacts(): LavieRunArtifactsView | null {
  const run = lavieRunStore.getSnapshot();
  if (!run || run.artifacts.length === 0) {
    artifactsSignature = "";
    artifactsView = null;
    return null;
  }
  const active = isLavieRunActive(run);
  const signature = [
    run.key,
    run.threadID ?? "",
    run.assistantMessageID ?? "",
    active ? "1" : "0",
    ...run.artifacts.map(
      (item) =>
        `${item.artifactID}@${item.version}:${item.status}:${String(item.valid)}:${item.title}`,
    ),
  ].join("|");
  if (signature !== artifactsSignature || !artifactsView) {
    artifactsSignature = signature;
    artifactsView = {
      runKey: run.key,
      threadID: run.threadID,
      assistantMessageID: run.assistantMessageID,
      active,
      artifacts: run.artifacts.map(meta),
    };
  }
  return artifactsView;
}

export function useLavieRunArtifacts() {
  return useSyncExternalStore(
    lavieRunStore.subscribe,
    getLavieRunArtifacts,
    () => null,
  );
}

/** One version being (or just) written by the run, with its source. */
export function useLavieRunArtifact(
  artifactID: string,
  version: number,
): LavieRunArtifact | null {
  const select = useCallback(
    () =>
      lavieRunStore
        .getSnapshot()
        ?.artifacts.find(
          (item) => item.artifactID === artifactID && item.version === version,
        ) ?? null,
    [artifactID, version],
  );
  return useSyncExternalStore(lavieRunStore.subscribe, select, () => null);
}

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

export function useOnline() {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

export function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof window.matchMedia !== "function") return () => undefined;
      const list = window.matchMedia(query);
      list.addEventListener?.("change", onChange);
      return () => list.removeEventListener?.("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () =>
      typeof window.matchMedia === "function" &&
      window.matchMedia(query).matches,
    () => false,
  );
}

/**
 * Seconds left until `until` (ms epoch), ticking once a second. `since` is
 * when the countdown began, so a clock read before it never inflates it.
 */
export function useCountdown(until: number | null, since = 0) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (until === null) return undefined;
    // `now` may date from an earlier render: catch up at once, then tick.
    const sync = window.setTimeout(() => setNow(Date.now()), 0);
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearTimeout(sync);
      window.clearInterval(timer);
    };
  }, [until]);
  return until === null
    ? 0
    : Math.max(0, Math.ceil((until - Math.max(now, since)) / 1000));
}

export const LAVIE_PINNED_DISTANCE = 80;

function scrollElementToBottom(element: HTMLElement, smooth: boolean) {
  const reduced =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (typeof element.scrollTo === "function")
    element.scrollTo({
      top: element.scrollHeight,
      behavior: smooth && !reduced ? "smooth" : "auto",
    });
  else element.scrollTop = element.scrollHeight;
}

/**
 * Smart auto-scroll: stays on the newest text only while the reader is
 * within 80px of the bottom. Scrolling up (wheel, touch, keys or the
 * scrollbar) lets go at once and shows a "jump to latest" button.
 */
export function useLavieAutoScroll() {
  // Callback refs: the scroller mounts only once the first turn exists.
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  const element = useRef<HTMLDivElement | null>(null);
  const pinned = useRef(true);
  const [showJump, setShowJump] = useState(false);

  const scrollToBottom = useCallback((smooth = false) => {
    pinned.current = true;
    setShowJump(false);
    if (element.current) scrollElementToBottom(element.current, smooth);
  }, []);

  useEffect(() => {
    element.current = scroller;
    if (!scroller) return undefined;
    scrollElementToBottom(scroller, false);
    const release = () => {
      if (!pinned.current) return;
      pinned.current = false;
      setShowJump(true);
    };
    const onScroll = () => {
      const distance =
        scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
      const near = distance <= LAVIE_PINNED_DISTANCE;
      pinned.current = near;
      setShowJump(!near);
    };
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY < 0) release();
    };
    const onKey = (event: KeyboardEvent) => {
      if (["ArrowUp", "PageUp", "Home"].includes(event.key)) release();
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    scroller.addEventListener("wheel", onWheel, { passive: true });
    scroller.addEventListener("keydown", onKey);
    let observer: ResizeObserver | null = null;
    if (content && typeof ResizeObserver === "function") {
      observer = new ResizeObserver(() => {
        if (pinned.current) scrollElementToBottom(scroller, false);
      });
      observer.observe(content);
    }
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      scroller.removeEventListener("wheel", onWheel);
      scroller.removeEventListener("keydown", onKey);
      observer?.disconnect();
    };
  }, [content, scroller]);

  return {
    contentRef: setContent,
    scrollToBottom,
    scrollerRef: setScroller,
    showJump,
  };
}
