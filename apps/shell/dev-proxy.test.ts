import { EventEmitter } from 'node:events';
import { createServer as createHttpServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { createServer, type ProxyOptions, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { BACKEND_RESPONSE_HEADERS, isolated, overriddenAddonBackends } from './dev-proxy';
import { mockServer } from './src/test/msw';

describe('isolated dev proxy', () => {
  it('forces the headers that keep backend bodies from rendering on the dev origin', () => {
    const proxy = new EventEmitter();
    const options = isolated({ target: 'http://localhost:11101' });
    options.configure?.(proxy as never, options);

    // A backend answering text/html with script in a JSON string, as the addons-manager does.
    const response = { headers: { 'content-type': 'text/html; charset=utf-8' } };
    proxy.emit('proxyRes', response);

    expect(response.headers).toMatchObject({
      'content-type': 'text/html; charset=utf-8',
      'content-security-policy': "default-src 'none'; sandbox",
      'content-disposition': 'attachment',
      'x-content-type-options': 'nosniff',
    });
    expect(BACKEND_RESPONSE_HEADERS['content-security-policy']).toContain('sandbox');
  });

  it.each([
    ['attachment; filename="report.csv"', 'attachment; filename="report.csv"'],
    ['inline; filename="report.html"', 'attachment'],
  ])('answers the content disposition %s with %s', (sent, received) => {
    const proxy = new EventEmitter();
    const options = isolated({});
    options.configure?.(proxy as never, options);
    const response = { headers: { 'content-disposition': sent } };
    proxy.emit('proxyRes', response);
    expect(response.headers['content-disposition']).toBe(received);
  });

  it('keeps the proxy options and an existing configure hook', () => {
    let configured = false;
    const base: ProxyOptions = {
      target: 'http://x',
      changeOrigin: true,
      configure: () => {
        configured = true;
      },
    };
    const options = isolated(base);
    options.configure?.(new EventEmitter() as never, options);
    expect(configured).toBe(true);
    expect(options).toMatchObject({ target: 'http://x', changeOrigin: true });
  });
});

describe('backend of an overridden addon', () => {
  let addon: Server;
  let addonUrl: string;
  let shell: ViteDevServer;

  const port = (server: Pick<Server, 'address'>) => (server.address() as AddressInfo).port;

  // node:http instead of fetch, which neither sends nor shows cookies.
  const get = (path: string, headers: Record<string, string> = {}) =>
    new Promise<{ status?: number; headers: NodeJS.Dict<string | string[]>; body: string }>(
      (resolve, reject) => {
        request({ port: port(shell.httpServer as Server), path, headers }, (response) => {
          let body = '';
          response.on('data', (chunk) => (body += String(chunk)));
          response.on('end', () =>
            resolve({ status: response.statusCode, headers: response.headers, body }),
          );
        })
          .on('error', reject)
          .end();
      },
    );

  const cookieOf = async (override: string) => {
    const { headers } = await get(`/?addon-override=${encodeURIComponent(override)}`);
    return headers['set-cookie']?.[0];
  };

  beforeAll(async () => {
    // These requests have to reach real servers, and MSW would intercept them.
    mockServer.close();
    addon = createHttpServer((req, res) => {
      res.setHeader('Content-Type', 'text/html');
      res.end(`${req.url} ${req.headers.authorization}`);
    });
    addon.on('upgrade', (req, socket) => {
      socket.end(
        `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nX-Path: ${req.url}\r\n\r\n`,
      );
    });
    await new Promise<void>((resolve) => addon.listen(0, '127.0.0.1', resolve));
    addonUrl = `http://127.0.0.1:${port(addon)}`;
    shell = await createServer({
      configFile: false,
      appType: 'custom',
      logLevel: 'silent',
      optimizeDeps: { noDiscovery: true },
      server: { port: 0, host: '127.0.0.1', watch: null, hmr: false },
      plugins: [overriddenAddonBackends()],
    });
    await shell.listen(0);
  });

  afterAll(async () => {
    await shell.close();
    addon.close();
    // The setup file closes it once more after the tests, which only works on a running one.
    mockServer.listen();
  });

  it('reaches the server the override points at, with the sandbox headers', async () => {
    const cookie = await cookieOf(`pools=${addonUrl}/mf-manifest.json`);
    expect(cookie).toContain('Path=/addon-assets/pools/;');

    const answer = await get('/addon-assets/pools/api/items/a%2Fb?all=1', {
      cookie: `other=1; ${cookie!.split(';')[0]}`,
      authorization: 'Bearer t',
    });
    expect(answer.body).toBe('/api/items/a%2Fb?all=1 Bearer t');
    expect(answer.headers).toMatchObject(BACKEND_RESPONSE_HEADERS);
  });

  it('passes WebSocket handshakes on', async () => {
    const cookie = (await cookieOf(`pools=${addonUrl}/mf-manifest.json`))!.split(';')[0]!;
    const path = await new Promise((resolve, reject) => {
      request({
        port: port(shell.httpServer as Server),
        path: '/addon-assets/pools/api/shell',
        headers: { cookie, connection: 'Upgrade', upgrade: 'websocket' },
      })
        .on('upgrade', (response, socket) => {
          socket.destroy();
          resolve(response.headers['x-path']);
        })
        .on('error', reject)
        .end();
    });
    expect(path).toBe('/api/shell');
  });

  it('forgets a removed override and ignores what is no http URL', async () => {
    expect(await cookieOf('pools=')).toContain('Max-Age=0');
    expect(await cookieOf('pools=javascript:alert(1)')).toBeUndefined();
    expect(await cookieOf(`../x=${addonUrl}/mf-manifest.json`)).toBeUndefined();
  });

  it('leaves everything else to the other handlers', async () => {
    expect((await get('/addon-assets/pools/api/items')).status).toBe(404);
  });
});
