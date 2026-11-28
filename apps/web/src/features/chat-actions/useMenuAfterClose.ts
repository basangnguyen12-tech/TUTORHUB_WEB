import { useCallback, useRef } from "react";

/**
 * MSG-ACTIONS-ZALO-01: runs a menu action once the menu has closed and Radix
 * is about to restore focus to the trigger. An action returns `true` when it
 * moved focus itself (an inline confirm, a checkbox, an undo notice), which
 * keeps Radix from pulling focus back. Dialogs open on the next tick so they
 * remember the trigger as their return target.
 */
export function useMenuAfterClose() {
  const pending = useRef<(() => boolean) | null>(null);
  const schedule = useCallback((action: () => boolean) => {
    pending.current = action;
  }, []);
  const onCloseAutoFocus = useCallback((event: Event) => {
    const action = pending.current;
    pending.current = null;
    if (action && action()) event.preventDefault();
  }, []);
  return { onCloseAutoFocus, schedule };
}
