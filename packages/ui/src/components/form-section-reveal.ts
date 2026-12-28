import { flushSync } from 'react-dom';

const REVEAL_EVENT = 'oakestra:reveal';

/**
 * Opens every closed `FormSection` around the given elements (a section counts as its own) before
 * it returns, so the caller can scroll to and focus them. A DOM event instead of a context, because
 * the callers (form, outline, save bar) sit at different places around the sections. Call it from
 * an event or a frame callback, not from an effect.
 */
export function revealSections(elements: Iterable<Element>): void {
  flushSync(() => {
    for (const element of elements) {
      element.dispatchEvent(new Event(REVEAL_EVENT, { bubbles: true }));
    }
  });
}

export function onReveal(section: Element, open: () => void): () => void {
  section.addEventListener(REVEAL_EVENT, open);
  return () => section.removeEventListener(REVEAL_EVENT, open);
}
