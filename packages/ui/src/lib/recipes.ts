/*
 * The few class recipes every component and page shares. They are constants, not utilities, so a
 * page can compose them with `cn()` and the look cannot drift per component again. Tailwind finds
 * the classes by scanning this file (see the @source in styles.css).
 */

/**
 * Keyboard focus of anything that is not a bordered input: buttons, links, tabs, rows, tiles.
 * Bordered inputs keep their own recipe (`border-ring` plus a 1px ring), because their border is
 * part of the indicator. The ring is solid: at half opacity it falls below 3:1.
 */
export const focusRingClassName = 'outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** The same ring drawn inside the element, for rows and tiles in a container that clips. */
export const focusRingInsetClassName =
  'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset';

/** Hover of a row or tile that can be clicked. One tint everywhere, so lists read alike. */
export const rowHoverClassName = 'transition-colors hover:bg-accent/50';

/** Title of a section, card or panel: one step above body text. */
export const sectionTitleClassName = 'text-base leading-6 font-semibold';

/** Title of a dialog, sheet or alert dialog. */
export const overlayTitleClassName = 'text-lg leading-6 font-semibold tracking-tight';

/** A link or link-like button on its own. One inside a sentence is underlined all the time. */
export const textLinkClassName = `rounded-sm text-primary underline-offset-4 hover:underline ${focusRingClassName}`;

/** A note under a section or figure. */
export const captionClassName = 'text-xs leading-5 text-muted-foreground';
