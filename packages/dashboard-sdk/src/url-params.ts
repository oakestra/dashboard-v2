import { useCallback, useContext, useLayoutEffect, useMemo, useRef } from 'react';
import {
  createPath,
  UNSAFE_NavigationContext as NavigationContext,
  useLocation,
  useNavigate,
  type Location,
} from 'react-router';

interface UrlState {
  /** The location of the last commit. */
  location: Location;
  /** The params last sent, until the router has rendered them. */
  params: URLSearchParams | null;
  /** The URLs sent since `location`, oldest first. */
  sent: string[];
}

// Keyed by the router's navigator, the one object all hooks below one router share, so it needs
// no context of ours and also works in a plain MemoryRouter.
const states = new WeakMap<object, UrlState>();

function stateOf(navigator: object, location: Location): UrlState {
  let state = states.get(navigator);
  if (!state) {
    state = { location, params: null, sent: [] };
    states.set(navigator, state);
  }
  return state;
}

/** Runs once per hook and commit; only the first call for a location does anything. */
function commit(state: UrlState, location: Location): void {
  if (state.location.key === location.key) return;
  state.location = location;
  // A location that no write asked for is a link or the back button, which discards them all. When
  // the router renders an earlier write first, the later ones stay pending.
  const landed = state.sent.indexOf(createPath({ ...location, hash: '' }));
  state.sent = landed === -1 ? [] : state.sent.slice(landed + 1);
  if (state.sent.length === 0) state.params = null;
}

/**
 * The search params and the one way the SDK's hooks write them. `update` replaces the history entry,
 * keeps the hash and is stable across URL changes.
 *
 * react-router applies a functional update to the params of the last render, so of two writes in
 * one event the second would undo the first, whichever hooks they come from. Here a write builds
 * on the params last sent below the same router.
 */
export function useUrlParams(): {
  params: URLSearchParams;
  update: (change: (params: URLSearchParams) => void) => void;
} {
  const { navigator } = useContext(NavigationContext);
  const location = useLocation();
  const navigate = useNavigate();
  const { search: currentSearch } = location;
  const params = useMemo(() => new URLSearchParams(currentSearch), [currentSearch]);
  const latest = useRef({ navigator, location, navigate });
  useLayoutEffect(() => {
    latest.current = { navigator, location, navigate };
    commit(stateOf(navigator, location), location);
  }, [navigator, location, navigate]);

  const update = useCallback((change: (params: URLSearchParams) => void) => {
    const state = stateOf(latest.current.navigator, latest.current.location);
    const { pathname, search, hash } = state.location;
    const next = new URLSearchParams(state.params ?? search);
    change(next);
    const query = next.toString();
    const target = { pathname, search: query ? `?${query}` : '' };
    state.params = next;
    state.sent.push(createPath(target));
    void latest.current.navigate({ search: target.search, hash }, { replace: true });
  }, []);

  return { params, update };
}

/** Sets `key`, or removes it when `value` is its default, so default views keep a clean URL. */
export function setOrDelete(
  params: URLSearchParams,
  key: string,
  value: string,
  fallback: string,
): void {
  if (value === fallback) params.delete(key);
  else params.set(key, value);
}
