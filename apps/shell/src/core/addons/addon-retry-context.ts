import { createContext, useContext } from 'react';

/** Loads a failed addon again at once, instead of at its next automatic retry. */
export type RetryAddon = (name: string) => void;

export const AddonRetryContext = createContext<RetryAddon | null>(null);

/** Null where no loader runs (tests that only render pages), so there is nothing to offer. */
export function useRetryAddon(): RetryAddon | null {
  return useContext(AddonRetryContext);
}
