import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent,
} from "react";

/**
 * SEARCH-FIELD-01: search mode for a page whose `SearchField` stands alone,
 * the same as the one over the conversation list. It lasts from focus until
 * the focus leaves the search area; ✕ and Escape clear the text and leave it
 * too, but keep the focus in the field.
 */
export function useSearchMode(
  value: string,
  onValueChange: (value: string) => void,
) {
  const inputRef = useRef<HTMLInputElement>(null);
  const staysClosed = useRef(false);
  const [open, setOpen] = useState(false);

  const leave = () => {
    onValueChange("");
    setOpen(false);
    staysClosed.current = true;
    inputRef.current?.focus();
    staysClosed.current = false;
  };

  return {
    /** For the element around the field and whatever it opens. */
    areaProps: {
      onBlur: (event: FocusEvent<HTMLElement>) => {
        const next = event.relatedTarget;
        if (!(next instanceof Node) || !event.currentTarget.contains(next)) {
          setOpen(false);
        }
      },
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        if (
          event.key === "Escape" &&
          !event.nativeEvent.isComposing &&
          (open || value)
        ) {
          event.preventDefault();
          leave();
        }
      },
    },
    /** For the `SearchField` itself. */
    fieldProps: {
      active: open || value.trim() !== "",
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        onValueChange(event.target.value);
        // Only a focused field is being searched in.
        if (event.target === document.activeElement) setOpen(true);
      },
      onClear: leave,
      onFocus: () => {
        if (!staysClosed.current) setOpen(true);
      },
      ref: inputRef,
      value,
    },
  };
}

/** A pause in typing this long asks the server. */
const SEARCH_PAUSE_MS = 300;

/**
 * SEARCH-FIELD-01: the text of a search the server answers. It is applied
 * after a short pause in typing, at once when the field is emptied, and on
 * Enter through `applyNow`.
 *
 * `applied` is what the page searches for by now. When something else changes
 * it (the Back button, "clear filters") the text follows.
 */
export function useAppliedSearch(
  applied: string,
  onApply: (search: string) => void,
) {
  const [text, setText] = useState(applied);
  const [seen, setSeen] = useState(applied);
  // Searches sent from here that `applied` has not reached yet: a change of
  // the URL takes a moment, and must not undo what was typed meanwhile.
  const [sent, setSent] = useState<readonly string[]>([]);
  if (seen !== applied) {
    const arrived = sent.indexOf(applied);
    setSeen(applied);
    setSent(arrived < 0 ? [] : sent.slice(arrived + 1));
    if (arrived < 0) setText(applied);
  }

  const wanted = text.trim();
  const latest = sent.at(-1) ?? applied;
  const applyNow = () => {
    if (wanted === latest) return;
    setSent([...sent, wanted]);
    onApply(wanted);
  };

  const applyAfterPause = useEffectEvent(applyNow);
  useEffect(() => {
    if (wanted === latest) return undefined;
    const timer = window.setTimeout(
      () => applyAfterPause(),
      wanted ? SEARCH_PAUSE_MS : 0,
    );
    return () => window.clearTimeout(timer);
  }, [latest, wanted]);

  return { applyNow, setText, text };
}
