import { createContext, useContext } from 'react';
import type * as React from 'react';

type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

/**
 * The level of the heading that owns the current part of the page. `Page` sets 1, every section
 * one more, so nested sections and empty states pick the next level without the author counting.
 * Without a provider (a component used on its own) each component keeps its documented default.
 */
const HeadingLevelContext = createContext<HeadingLevel | undefined>(undefined);

function clampLevel(level: number): HeadingLevel {
  return Math.min(6, Math.max(1, level)) as HeadingLevel;
}

/** The level a heading here should use: `explicit`, else one below the owner, else `fallback`. */
function useHeadingLevel(explicit: number | undefined, fallback: HeadingLevel): HeadingLevel {
  const owner = useContext(HeadingLevelContext);
  if (explicit !== undefined) return clampLevel(explicit);
  return owner === undefined ? fallback : clampLevel(owner + 1);
}

function HeadingLevelProvider({
  level,
  children,
}: {
  level: HeadingLevel;
  children: React.ReactNode;
}) {
  return <HeadingLevelContext.Provider value={level}>{children}</HeadingLevelContext.Provider>;
}

export { HeadingLevelProvider, useHeadingLevel };
export type { HeadingLevel };
