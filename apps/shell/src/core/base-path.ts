/*
 * The site's base path is `/` everywhere except the static demo, which GitHub Pages serves below the
 * repository name (`/dashboard-v2/`). Vite sets `BASE_URL` from `base` at build time.
 */

/**
 * A file the site serves itself (config, brand images, addon remotes) under the base path.
 * `path` is root-relative as it would be without a base: `/config.json`.
 */
export function sitePath(path: string): string {
  return `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;
}

/**
 * The path as routes and links name it. The router's `location` and a loader's `request.url`
 * include the basename, while `navigate()` and `redirect()` add it again.
 */
export function withoutBasename(pathname: string): string {
  const base = routerBasename();
  if (!base || (pathname !== base && !pathname.startsWith(`${base}/`))) return pathname;
  return pathname.slice(base.length) || '/';
}

/** The router's basename: the base path without its trailing slash, undefined at the root. */
export function routerBasename(): string | undefined {
  const trimmed = import.meta.env.BASE_URL.replace(/\/$/, '');
  return trimmed === '' ? undefined : trimmed;
}
