import { memo, useLayoutEffect, useRef } from "react";

/**
 * LAVIE-01B: KaTeX (MIT) and its stylesheet/fonts are one lazy chunk,
 * requested the first time an answer contains math; everything is served
 * from this origin (no CDN). KaTeX writes its own markup into an element
 * React does not manage. The source stays visible until that succeeds, and
 * whenever the formula is still incomplete or invalid, so nothing jumps.
 */
type Katex = (typeof import("katex"))["default"];

let katexModule: Promise<Katex> | null = null;
let loadedKatex: Katex | null = null;

function loadKatex() {
  katexModule ??= Promise.all([
    import("katex"),
    import("katex/dist/katex.min.css"),
  ]).then(
    ([module]) => {
      loadedKatex = module.default;
      return module.default;
    },
    (error: unknown) => {
      katexModule = null;
      throw error;
    },
  );
  return katexModule;
}

function paintMath(
  katex: Katex,
  wrapper: HTMLElement,
  target: HTMLElement,
  source: HTMLElement,
  expression: string,
  display: boolean,
) {
  let ready: boolean;
  try {
    katex.render(expression, target, {
      displayMode: display,
      maxExpand: 500,
      maxSize: 40,
      output: "htmlAndMathml",
      strict: "ignore",
      throwOnError: false,
      trust: false,
    });
    ready = target.querySelector(".katex-error") === null;
  } catch {
    ready = false;
  }
  if (!ready) target.replaceChildren();
  target.hidden = !ready;
  source.hidden = ready;
  wrapper.dataset.state = ready ? "ready" : "invalid";
}

export const LavieMath = memo(function LavieMath({
  block,
  display,
  expression,
}: {
  /** A block-level formula (its own paragraph). */
  block: boolean;
  display: boolean;
  expression: string;
}) {
  const wrapper = useRef<HTMLElement>(null);
  const target = useRef<HTMLSpanElement>(null);
  const source = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    let active = true;
    const paint = (katex: Katex) => {
      if (active && wrapper.current && target.current && source.current)
        paintMath(
          katex,
          wrapper.current,
          target.current,
          source.current,
          expression,
          display,
        );
    };
    if (loadedKatex) paint(loadedKatex);
    else
      loadKatex().then(paint, () => {
        if (active && wrapper.current)
          wrapper.current.dataset.state = "invalid";
      });
    return () => {
      active = false;
    };
  }, [display, expression]);

  const children = (
    <>
      {/* Filled by KaTeX; shown once a formula renders cleanly. */}
      <span className="lavie-math__render" hidden ref={target} />
      <code className="lavie-math__source" ref={source}>
        {expression}
      </code>
    </>
  );
  return block ? (
    <div
      className="lavie-math"
      data-display={display ? "true" : undefined}
      data-state="pending"
      ref={(node) => {
        wrapper.current = node;
      }}
    >
      {children}
    </div>
  ) : (
    <span
      className="lavie-math"
      data-display={display ? "true" : undefined}
      data-state="pending"
      ref={(node) => {
        wrapper.current = node;
      }}
    >
      {children}
    </span>
  );
});
