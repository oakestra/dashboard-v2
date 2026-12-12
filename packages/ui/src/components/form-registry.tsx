import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type * as React from 'react';

/** What the outline shows for one section. */
interface OutlineEntry {
  id: string;
  title: React.ReactNode;
  invalid: boolean;
}

interface OutlineRegistry {
  entries: readonly OutlineEntry[];
  register: (entry: OutlineEntry) => () => void;
}

const OutlineContext = createContext<OutlineRegistry | null>(null);

/** Sections in document order: they mount in tree order, but conditional ones join later. */
function inDocumentOrder(entries: readonly OutlineEntry[]): OutlineEntry[] {
  if (typeof document === 'undefined') return [...entries];
  return [...entries].sort((a, b) => {
    const first = document.getElementById(a.id);
    const second = document.getElementById(b.id);
    if (!first || !second) return 0;
    return first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
  });
}

function OutlineProvider({ children }: { children: React.ReactNode }) {
  const [entries, setEntries] = useState<readonly OutlineEntry[]>([]);
  const register = useCallback((entry: OutlineEntry) => {
    setEntries((current) =>
      inDocumentOrder([...current.filter((other) => other.id !== entry.id), entry]),
    );
    return () => setEntries((current) => current.filter((other) => other.id !== entry.id));
  }, []);
  const value = useMemo(() => ({ entries, register }), [entries, register]);
  return <OutlineContext.Provider value={value}>{children}</OutlineContext.Provider>;
}

function useOutline(): OutlineRegistry | null {
  return useContext(OutlineContext);
}

interface SectionStatus {
  /** A field (or nested section) tells the section it sits in whether it is invalid. */
  report: (key: string, invalid: boolean) => void;
  forget: (key: string) => void;
}

const SectionStatusContext = createContext<SectionStatus | null>(null);

/**
 * Collects the validity of everything inside one section, so the section can open itself and the
 * outline can mark it, without anyone keeping a list of which field belongs where.
 */
function useSectionStatus(): { status: SectionStatus; invalid: boolean } {
  const keys = useRef(new Set<string>());
  const [invalid, setInvalid] = useState(false);
  const status = useMemo<SectionStatus>(
    () => ({
      report(key, isInvalid) {
        if (isInvalid) keys.current.add(key);
        else keys.current.delete(key);
        setInvalid(keys.current.size > 0);
      },
      forget(key) {
        keys.current.delete(key);
        setInvalid(keys.current.size > 0);
      },
    }),
    [],
  );
  return { status, invalid };
}

/**
 * Reports a field's validity to the `FormSection` around it. `SettingRow` and the bound fields
 * of `@oakestra/ui/form` call this; call it yourself only for a hand-built field.
 */
function useFieldStatus(key: string, state: { invalid: boolean }): void {
  const status = useContext(SectionStatusContext);
  const { invalid } = state;
  // Layout effect: a closed section has to open before the browser paints the failed submit.
  useLayoutEffect(() => {
    if (!status) return;
    status.report(key, invalid);
    return () => status.forget(key);
  }, [status, key, invalid]);
}

export { OutlineProvider, SectionStatusContext, useFieldStatus, useOutline, useSectionStatus };
export type { OutlineEntry };
