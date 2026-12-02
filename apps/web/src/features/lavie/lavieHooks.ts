import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { lavieRunStore } from "./lavieRunController";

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
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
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
