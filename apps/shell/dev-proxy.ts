import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';

import type { Plugin, ProxyOptions } from 'vite';

/**
 * Same response headers as the nginx locations for these proxies: the addons-manager answers JSON
 * as text/html with unescaped user input, so it must not be renderable on the dev origin.
 */
export const BACKEND_RESPONSE_HEADERS = {
  'content-security-policy': "default-src 'none'; sandbox",
  'content-disposition': 'attachment',
  'x-content-type-options': 'nosniff',
} as const;

export function isolated(options: ProxyOptions): ProxyOptions {
  return {
    ...options,
    configure(proxy, proxyOptions) {
      options.configure?.(proxy, proxyOptions);
      proxy.on('proxyRes', (response) => {
        const disposition = response.headers['content-disposition'];
        Object.assign(response.headers, BACKEND_RESPONSE_HEADERS);
        // Keeps the file name of an attachment, like nginx does for addon backends.
        if (disposition && /^attachment\s*(?:;|$)/i.test(disposition)) {
          response.headers['content-disposition'] = disposition;
        }
      });
    },
  };
}

const OVERRIDE_COOKIE = 'oakestra-addon-override';

/**
 * The shell keeps its dev overrides (`?addon-override=<name>=<manifest URL>`, see
 * src/core/addons/dev-override.ts) in localStorage, which the dev server cannot read. So the server
 * sets a cookie when it sees the parameter: one per addon, sent with that addon's requests only,
 * until `?addon-override=<name>=` removes it.
 */
function overrideCookies(url: string): string[] {
  return new URL(url, 'http://localhost').searchParams.getAll('addon-override').flatMap((param) => {
    const [, name, manifest] = /^([a-z0-9-]+)=(.*)$/.exec(param) ?? [];
    if (name === undefined || manifest === undefined) return [];
    const attributes = `Path=/addon-assets/${name}/; HttpOnly; SameSite=Strict`;
    if (manifest === '') return [`${OVERRIDE_COOKIE}=; ${attributes}; Max-Age=0`];
    if (!/^https?:\/\//.test(manifest) || !URL.canParse(manifest)) return [];
    // The addon answers its API next to its manifest, in a dev server and in a deployment.
    const target = encodeURIComponent(new URL('.', manifest).href.replace(/\/$/, ''));
    return [`${OVERRIDE_COOKIE}=${target}; ${attributes}; Max-Age=31536000`];
  });
}

/** The addon server a request to `/addon-assets/<name>/api/` belongs to, and its path there. */
function overrideTarget(req: IncomingMessage): { target: string; path: string } | undefined {
  const path = /^\/addon-assets\/[a-z0-9-]+(\/api\/.*)$/.exec(req.url ?? '')?.[1];
  const cookie = new RegExp(`(?:^|;\\s*)${OVERRIDE_COOKIE}=([^;]+)`).exec(
    req.headers.cookie ?? '',
  )?.[1];
  return path && cookie ? { target: decodeURIComponent(cookie), path } : undefined;
}

type ProxyServer = Parameters<NonNullable<ProxyOptions['configure']>>[0];

/**
 * Sends the backend requests of an addon under a dev override to the server the override points
 * at, so an addon with a backend only needs `oakestraAddon({ backend })` during development.
 * Has to come before `addonAssetsNotFound`, which answers for every addon it does not know.
 */
export function overriddenAddonBackends(): Plugin {
  let proxy: ProxyServer | undefined;
  return {
    name: 'oakestra:overridden-addon-backends',
    apply: 'serve',
    config: () => ({
      server: {
        proxy: {
          // Matches no request. It only makes Vite create the proxy with its error handling; the
          // target differs per request, which `server.proxy` cannot express.
          '^(?!)': isolated({
            changeOrigin: true,
            configure: (server) => {
              proxy = server;
            },
          }),
        },
      },
    }),
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const override = overrideTarget(req);
        if (override && proxy) {
          req.url = override.path;
          proxy.web(req, res, { target: override.target });
          return;
        }
        const cookies = req.url?.includes('addon-override=') ? overrideCookies(req.url) : [];
        if (cookies.length > 0) res.setHeader('Set-Cookie', cookies);
        next();
      });
      server.httpServer?.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
        const override = overrideTarget(req);
        if (!override || !proxy) return;
        req.url = override.path;
        proxy.ws(req, socket, head, { target: override.target });
      });
    },
  };
}
