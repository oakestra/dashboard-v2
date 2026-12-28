const ORIGIN = 'http://dashboard.invalid';

/**
 * `value` as a page of this dashboard, normalised to path, query and fragment, or null when it is
 * anything else. Parsed instead of looking for a leading slash, because the URL parser reads
 * `//host`, `/\host` and a tab between the slashes as another origin.
 */
export function parseAppPath(value: string): string | null {
  if (!value.startsWith('/') || value.includes('\\')) return null;
  let url: URL;
  try {
    url = new URL(value, ORIGIN);
  } catch {
    return null;
  }
  // Resolving dot segments can produce a leading `//` that was not there before (`/..//host`).
  if (url.origin !== ORIGIN || url.pathname.startsWith('//')) return null;
  return url.pathname + url.search + url.hash;
}

/** For `navigate` of a command context, which only leads to pages of the dashboard. */
export function assertAppPath(path: string): void {
  if (parseAppPath(path) === null) {
    throw new Error(`navigate() needs an absolute path of the dashboard, got "${path}"`);
  }
}
