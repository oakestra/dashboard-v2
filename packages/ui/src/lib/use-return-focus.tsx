import { useContext, useLayoutEffect, useRef, useState } from 'react';
import type * as React from 'react';

import { PageChromeContext } from '../components/page-chrome';

/** What had focus, with an item of a menu (which closes) resolved to the button that opened it. */
function readFocusOwner(): HTMLElement | null {
  let element = document.activeElement;
  // Radix labels a menu with its trigger; the trigger of a submenu sits in a menu itself.
  for (
    let menu = element?.closest('[role="menu"]');
    menu;
    menu = element?.closest('[role="menu"]')
  ) {
    const trigger = document.getElementById(menu.getAttribute('aria-labelledby') ?? '');
    if (!trigger || menu.contains(trigger)) break;
    element = trigger;
  }
  return element instanceof HTMLElement && element !== document.body ? element : null;
}

/**
 * Reads the focus while the content renders for the first time. An effect or `onOpenAutoFocus`
 * would be too late: a field with `autoFocus` takes the focus when React commits.
 */
function FocusOwnerRecorder({ ownerRef }: { ownerRef: React.RefObject<HTMLElement | null> }) {
  const [element] = useState(readFocusOwner);
  useLayoutEffect(() => {
    ownerRef.current = element;
  }, [ownerRef, element]);
  return null;
}

/**
 * Gives focus back to whatever had it before an overlay opened. Radix only knows the overlay's
 * own Trigger, and an overlay opened through `open` has none, so focus would drop to the body and
 * the next Tab would start at the top of the page.
 *
 * Render `recorder` inside the overlay's content and pass `onCloseAutoFocus` to it.
 */
export function useReturnFocus(onCloseAutoFocus: ((event: Event) => void) | undefined) {
  const { focusFallback } = useContext(PageChromeContext);
  const owner = useRef<HTMLElement | null>(null);

  const handleCloseAutoFocus = (event: Event) => {
    onCloseAutoFocus?.(event);
    if (event.defaultPrevented) return;
    const content = event.currentTarget as HTMLElement | null;
    const active = document.activeElement;
    // Focus has already moved on: to the next overlay, or to what was clicked behind this one.
    if (active && active !== document.body && !content?.contains(active)) {
      event.preventDefault();
      return;
    }
    owner.current?.focus({ preventScroll: true });
    if (owner.current && document.activeElement === owner.current) {
      event.preventDefault();
      return;
    }
    // The owner is gone (a deleted row) or was never focused (Safari does not focus a clicked
    // button). Radix now tries the overlay's Trigger; the fallback is for when that fails too.
    queueMicrotask(() => {
      if (document.activeElement === document.body)
        focusFallback?.()?.focus({ preventScroll: true });
    });
  };

  return {
    recorder: <FocusOwnerRecorder ownerRef={owner} />,
    onCloseAutoFocus: handleCloseAutoFocus,
  };
}
