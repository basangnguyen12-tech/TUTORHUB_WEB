import { act, cleanup, render, screen } from "@testing-library/react";
import { Suspense } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { lazyPage, usePageChunkPending } from "./lazyPage";

function PendingProbe() {
  return <p>{usePageChunkPending() ? "pending" : "idle"}</p>;
}

function LoadedPage() {
  return <h1>Loaded page</h1>;
}

describe("lazyPage", () => {
  afterEach(() => {
    cleanup();
  });

  it("reports a page chunk as pending until it settles", async () => {
    let resolveChunk: (module: { default: typeof LoadedPage }) => void = () =>
      undefined;
    const Page = lazyPage(
      () =>
        new Promise<{ default: typeof LoadedPage }>((resolve) => {
          resolveChunk = resolve;
        }),
    );

    render(
      <>
        <PendingProbe />
        <Suspense fallback={<p>Loading</p>}>
          <Page />
        </Suspense>
      </>,
    );

    expect(await screen.findByText("pending")).toBeInTheDocument();
    expect(screen.getByText("Loading")).toBeInTheDocument();

    await act(async () => {
      resolveChunk({ default: LoadedPage });
    });

    expect(
      await screen.findByRole("heading", { name: "Loaded page" }),
    ).toBeInTheDocument();
    expect(screen.getByText("idle")).toBeInTheDocument();
  });

  it("clears the pending count when a chunk fails", async () => {
    let rejectChunk: (error: Error) => void = () => undefined;
    const Page = lazyPage(
      () =>
        new Promise<{ default: typeof LoadedPage }>((_, reject) => {
          rejectChunk = reject;
        }),
    );
    render(
      <>
        <PendingProbe />
        <Suspense fallback={<p>Loading</p>}>
          <Page />
        </Suspense>
      </>,
    );
    expect(await screen.findByText("pending")).toBeInTheDocument();

    // Rendering the rejected lazy page would throw to an error boundary;
    // only the count matters here, so stop rendering it first.
    cleanup();
    render(<PendingProbe />);
    await act(async () => {
      rejectChunk(new Error("chunk failed"));
    });

    expect(screen.getByText("idle")).toBeInTheDocument();
  });
});
