/**
 * LOADING-UX-01: hand-off from the static boot splash in index.html to React.
 *
 * The splash stays on top while any full-screen `LoadingScreen` is mounted, so
 * its animation never restarts when React takes over. It fades out once the
 * app renders something real (the shell with its skeleton, a public page), or
 * earlier when a `LoadingScreen` needs to show its slow-connection message.
 */

const BOOT_SPLASH_ID = "th-boot";
const LEAVING_CLASS = "th-boot--leaving";
/** Matches the 240ms opacity transition in index.html, plus slack. */
const REMOVE_AFTER_MS = 400;

let activeLoaders = 0;
let checkScheduled = false;
let dismissed = false;

export function dismissBootSplash() {
  if (dismissed || typeof document === "undefined") return;
  dismissed = true;
  const splash = document.getElementById(BOOT_SPLASH_ID);
  if (!splash) return;
  splash.classList.add(LEAVING_CLASS);
  window.setTimeout(() => splash.remove(), REMOVE_AFTER_MS);
}

/**
 * Defers the check by a task so a loader that unmounts and another that
 * mounts in the same commit (or StrictMode's double effects) never let the
 * splash go early.
 */
export function scheduleBootSplashCheck() {
  if (dismissed || checkScheduled || typeof window === "undefined") return;
  checkScheduled = true;
  window.setTimeout(() => {
    checkScheduled = false;
    if (activeLoaders === 0) dismissBootSplash();
  }, 0);
}

/** Keeps the splash up while the caller is mounted; returns the release. */
export function retainBootSplash(): () => void {
  activeLoaders += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeLoaders -= 1;
    scheduleBootSplashCheck();
  };
}
