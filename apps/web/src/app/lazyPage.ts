import { lazy, useSyncExternalStore, type ComponentType } from "react";

/**
 * LOADING-UX-01: `React.lazy` for route pages, plus a count of page chunks
 * still downloading.
 *
 * React Router wraps navigations in `startTransition`, so moving to a page
 * whose chunk is not loaded yet keeps the previous page on screen without any
 * signal, and `useNavigation()` stays idle because these routes have no
 * loaders. The shell reads this count to drive its top progress bar.
 */

let pendingChunks = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return pendingChunks;
}

function trackChunk(chunk: Promise<unknown>) {
  // React calls the lazy factory while rendering; notifying subscribers there
  // would update another component mid-render, so the count moves a microtask
  // later. Settling also lands in a later microtask, so the order holds.
  queueMicrotask(() => {
    pendingChunks += 1;
    emit();
  });
  const settle = () => {
    pendingChunks -= 1;
    emit();
  };
  chunk.then(settle, settle);
}

/** Route pages render from route config with no props. */
interface PageModule {
  default: ComponentType<object>;
}

export function lazyPage(load: () => Promise<PageModule>) {
  return lazy(() => {
    const chunk = load();
    trackChunk(chunk);
    return chunk;
  });
}

/** True while at least one route page chunk is still downloading. */
export function usePageChunkPending() {
  return useSyncExternalStore(subscribe, getSnapshot, () => 0) > 0;
}
