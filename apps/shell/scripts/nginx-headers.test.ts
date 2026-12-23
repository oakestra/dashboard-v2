import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

// vitest runs with apps/shell as the working directory.
const template = readFileSync(resolve(process.cwd(), 'docker/nginx.conf.template'), 'utf8');

/** Body of a top-level `location <selector> { ... }` inside the server block. */
function locationBody(selector: string): string {
  const start = template.indexOf(`location ${selector} {`);
  if (start < 0) throw new Error(`no location ${selector}`);
  const open = template.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < template.length; i += 1) {
    if (template[i] === '{') depth += 1;
    if (template[i] === '}') depth -= 1;
    if (depth === 0) return template.slice(open + 1, i);
  }
  throw new Error(`unterminated location ${selector}`);
}

const CONTENT_DISPOSITION = 'add_header Content-Disposition "attachment" always;';
const SANDBOX_HEADERS = [
  `add_header Content-Security-Policy "default-src 'none'; sandbox" always;`,
  'add_header X-Content-Type-Options nosniff always;',
];

// nginx stops inheriting add_header from the server block as soon as a location has its own, so
// every proxy location must carry the full set itself.
describe('nginx proxy locations that serve backend bodies', () => {
  it.each(['= /ui-addons', '/addons-api/', '/marketplace-api/'])(
    '%s sandboxes the response and disables sniffing',
    (selector) => {
      const body = locationBody(selector);
      for (const header of SANDBOX_HEADERS) expect(body).toContain(header);
      expect(body).toContain(CONTENT_DISPOSITION);
      expect(body).toContain('add_header Cache-Control "no-store" always;');
    },
  );

  it('sandboxes the addon backends behind /addon-assets/<name>/api/', () => {
    const body = locationBody('~ ^/addon-assets/([a-z0-9-]+)/api/');
    for (const header of SANDBOX_HEADERS) expect(body).toContain(header);
    // Hidden first: two different values make browsers fail the response.
    expect(body).toContain('proxy_hide_header Content-Disposition;');
    expect(body).toContain('add_header Content-Disposition $addon_api_disposition always;');
    // Above nginx's 1m default, so the addon's container sets the effective limit.
    expect(body).toContain('client_max_body_size 32m;');
    expect(template.indexOf('/api/ {')).toBeLessThan(
      template.indexOf('location ~ ^/addon-assets/([a-z0-9-]+)/ {'),
    );
  });

  it('revalidates the manifest of every addon, whatever its container sends', () => {
    const selector = '~ ^/addon-assets/([a-z0-9-]+)/mf-manifest\\.json$';
    const body = locationBody(selector);
    expect(body).toContain('proxy_hide_header Cache-Control;');
    expect(body).toContain('add_header Cache-Control "no-cache" always;');
    expect(body).toContain('add_header X-Content-Type-Options nosniff always;');
    expect(template.indexOf(`location ${selector} {`)).toBeLessThan(
      template.indexOf('location ~ ^/addon-assets/([a-z0-9-]+)/ {'),
    );
  });

  it('waits longer for an addon backend than the proxy in the addon container', () => {
    const body = locationBody('~ ^/addon-assets/([a-z0-9-]+)/api/');
    const seconds = Number(/^ *proxy_read_timeout (\d+)s;$/m.exec(body)?.[1]);
    expect(seconds).toBeGreaterThan(330);
  });

  it('forwards WebSocket handshakes to addon backends', () => {
    const body = locationBody('~ ^/addon-assets/([a-z0-9-]+)/api/');
    expect(body).toContain('proxy_set_header Upgrade $http_upgrade;');
    expect(body).toContain('proxy_set_header Connection $connection_upgrade;');
  });

  it('keeps the baseline directives on the shell entry point', () => {
    const body = locationBody('= /index.html');
    expect(body).toContain('frame-ancestors');
    expect(body).toContain('X-Content-Type-Options');
  });

  it.each([
    ['= /preset.json', 'no-cache'],
    ['~ ^/bundled-addons/[a-z0-9-]+/assets/', 'public, max-age=31536000, immutable'],
    ['/bundled-addons/', 'no-cache'],
  ])(
    'static location %s repeats the nosniff header and never falls back to the SPA',
    (selector, cache) => {
      const body = locationBody(selector);
      expect(body).toContain(`add_header Cache-Control "${cache}" always;`);
      expect(body).toContain('add_header X-Content-Type-Options nosniff always;');
      expect(body).toContain('try_files $uri =404;');
    },
  );

  it('revalidates everything bundled addons serve outside assets/, and refuses framing', () => {
    const body = locationBody('/bundled-addons/');
    expect(body).not.toContain('immutable');
    expect(body).toContain(`add_header Content-Security-Policy "frame-ancestors 'none'" always;`);
  });

  it('marks only content-hashed build output immutable', () => {
    const immutable = [...template.matchAll(/location ([^{]*)\{([^}]*)\}/g)]
      .filter(([, , body]) => String(body).includes('immutable'))
      .map(([, selector]) => String(selector).trim());
    expect(immutable).toEqual(['~ ^/bundled-addons/[a-z0-9-]+/assets/', '/assets/']);
  });
});

/** The entries of a `map` block: a pattern, or `default`, and the value it gives. */
function mapEntries(variable: string): { pattern: RegExp; value: string }[] {
  const start = template.indexOf(`${variable} {`);
  const body = template.slice(start, template.indexOf('\n}', start));
  return [...body.matchAll(/^ {2}"~(\*?)(.*)" (\S+);$/gm)].map(([, flag, source, value]) => ({
    pattern: new RegExp(source!, flag === '*' ? 'i' : ''),
    value: value!,
  }));
}

it('keeps the file name of an addon backend attachment, and nothing else it sends', () => {
  const [entry, ...others] = mapEntries(
    'map $upstream_http_content_disposition $addon_api_disposition',
  );
  expect(others).toEqual([]);
  expect(entry!.value).toBe('$upstream_http_content_disposition');
  expect('attachment; filename="report.csv"').toMatch(entry!.pattern);
  expect('Attachment').toMatch(entry!.pattern);
  for (const other of ['', 'inline', 'inline; filename="attachment"', 'attachments']) {
    expect(other).not.toMatch(entry!.pattern);
  }
});

// nginx is not available in unit tests, but it and JavaScript read these patterns the same way.
describe('the path addon backends receive', () => {
  const entries = mapEntries('map $request_uri $addon_api_path');
  const forwarded = (requestUri: string) => {
    for (const { pattern, value } of entries) {
      const match = pattern.exec(requestUri);
      if (match) return value === '""' ? '' : match.groups?.[value.slice(1)];
    }
    return '';
  };

  it.each([
    ['/addon-assets/x/api/pools', '/api/pools'],
    ['/addon-assets/x/api/pools/a%2Fb%20c%3Fd?all=1', '/api/pools/a%2Fb%20c%3Fd?all=1'],
    ['/addon-assets/x-1/api/v1..2/.../a..b', '/api/v1..2/.../a..b'],
    ['/addon-assets/x/api/files?path=../a', '/api/files?path=../a'],
  ])('is %s as sent', (requestUri, path) => {
    expect(forwarded(requestUri)).toBe(path);
  });

  it.each([
    '/addon-assets/x/api/../assets/a.js',
    '/addon-assets/x/api/..',
    '/addon-assets/x/api/..?a=1',
    '/addon-assets/x/api/%2e%2E/a',
    '/addon-assets/x/api/.%2e/a',
    '/addon-assets/x/api/a%2F..%2fb',
    '/addon-assets/x/api/a\\..\\b',
    '/addon-assets/x/api/a%5c..%5Cb',
    '/addon-assets/x/assets/../api/a',
    // Other spellings nginx normalizes before it picks the location.
    '/addon-assets//x/api/a',
    '/addon-assets/x/%61pi/a',
  ])('is refused for %s', (requestUri) => {
    expect(forwarded(requestUri)).toBe('');
  });
});
