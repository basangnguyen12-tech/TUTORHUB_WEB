import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type BootSplashModule = typeof import("./bootSplash");

async function loadFreshModule(): Promise<BootSplashModule> {
  vi.resetModules();
  return import("./bootSplash");
}

function mountSplash() {
  const splash = document.createElement("div");
  splash.id = "th-boot";
  document.body.append(splash);
  return splash;
}

describe("boot splash hand-off", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    document.getElementById("th-boot")?.remove();
    vi.useRealTimers();
  });

  it("leaves on the first check when no loader holds it", async () => {
    const { scheduleBootSplashCheck } = await loadFreshModule();
    const splash = mountSplash();

    scheduleBootSplashCheck();
    vi.advanceTimersByTime(0);
    expect(splash).toHaveClass("th-boot--leaving");

    vi.advanceTimersByTime(400);
    expect(document.getElementById("th-boot")).toBeNull();
  });

  it("stays while a loader is mounted and leaves after it releases", async () => {
    const { retainBootSplash, scheduleBootSplashCheck } =
      await loadFreshModule();
    const splash = mountSplash();

    const release = retainBootSplash();
    scheduleBootSplashCheck();
    vi.advanceTimersByTime(0);
    expect(splash).not.toHaveClass("th-boot--leaving");

    release();
    vi.advanceTimersByTime(0);
    expect(splash).toHaveClass("th-boot--leaving");
  });

  it("survives a loader handing over to another in the same tick", async () => {
    const { retainBootSplash } = await loadFreshModule();
    const splash = mountSplash();

    const releaseFirst = retainBootSplash();
    releaseFirst();
    const releaseSecond = retainBootSplash();
    vi.advanceTimersByTime(0);
    expect(splash).not.toHaveClass("th-boot--leaving");

    releaseSecond();
    releaseSecond();
    vi.advanceTimersByTime(0);
    expect(splash).toHaveClass("th-boot--leaving");
  });
});
