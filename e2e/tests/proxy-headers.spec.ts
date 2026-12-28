import { expect, test, type AddonManifest } from './fixtures.ts';

// The addons-manager answers JSON as text/html with unescaped user input. Opened as a page on the
// dashboard origin that would run script next to the refresh token in localStorage.
test.describe('backend proxies', () => {
  for (const path of ['/addons-api/', '/marketplace-api/', '/ui-addons']) {
    test(`${path} cannot be rendered as a page`, async ({ request }) => {
      const response = await request.get(path);
      expect(response.ok()).toBe(true);
      const headers = response.headers();
      expect(headers['content-security-policy']).toBe("default-src 'none'; sandbox");
      expect(headers['x-content-type-options']).toBe('nosniff');
      expect(headers['content-disposition']).toBe('attachment');
      expect(headers['cache-control']).toContain('no-store');
    });
  }

  // An addon's backend is third-party code on the same origin. The example container has no
  // backend and answers 404, which still has to carry the sandbox (nginx adds it with `always`).
  test('/addon-assets/<name>/api/ cannot be rendered as a page', async ({ request }) => {
    const response = await request.get('/addon-assets/example/api/anything');
    const headers = response.headers();
    expect(headers['content-security-policy']).toBe("default-src 'none'; sandbox");
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['content-disposition']).toBe('attachment');
  });
});

// Two different values make Chromium fail the response, so a backend's own header must not be
// joined by the dashboard's. `addonui-echo` sends one on these two paths.
test.describe('content disposition of addon backends', () => {
  for (const [path, value] of [
    ['report', 'attachment; filename="report.csv"'],
    ['page', 'attachment'],
  ] as const) {
    test(`/api/${path} arrives with one value`, async ({ request }) => {
      const response = await request.get(`/addon-assets/echo/api/${path}`);
      expect(response.status()).toBe(200);
      const values = response
        .headersArray()
        .filter(({ name }) => name.toLowerCase() === 'content-disposition')
        .map((header) => header.value);
      expect(values).toEqual([value]);
    });
  }
});

// `addonui-echo` in compose.dev.yml answers other paths with the request path as it received it.
test.describe('paths of addon backend requests', () => {
  test('arrive as the browser sent them', async ({ request }) => {
    const path = '/api/pools/a%2Fb%20c%3Fd?all=1&name=x%26y';
    const response = await request.get(`/addon-assets/echo${path}`);
    expect(response.status()).toBe(200);
    expect(await response.text()).toBe(path);
  });

  for (const segment of ['..%2f', '..%2F', '%2e%2e%2f']) {
    test(`are refused with ${segment} in them`, async ({ request }) => {
      const response = await request.get(`/addon-assets/echo/api/pools/${segment}users`);
      expect(response.status()).toBe(400);
      expect(await response.text()).not.toContain('users');
    });
  }
});

test.describe('caching of addon files', () => {
  test('the manifest is always revalidated', async ({ request }) => {
    const example = await request.get('/addon-assets/example/mf-manifest.json');
    expect(example.ok()).toBe(true);
    expect(example.headers()['cache-control']).toBe('no-cache');

    // This container asks for an hour, which would keep the old addon running after an upgrade.
    const echo = await request.get('/addon-assets/echo/mf-manifest.json');
    expect(await echo.text()).toBe('/mf-manifest.json');
    expect(echo.headers()['cache-control']).toBe('no-cache');
  });

  test('the files the manifest names are hashed, and immutable below assets/', async ({
    request,
  }) => {
    const manifest = (await (
      await request.get('/addon-assets/example/mf-manifest.json')
    ).json()) as AddonManifest;
    const { path, name } = manifest.metaData.remoteEntry;
    expect(path).toBe('');
    expect(name).toMatch(/^remoteEntry-[\w-]{8,}\.js$/);
    const entry = await request.get(`/addon-assets/example/${name}`);
    expect(entry.ok()).toBe(true);
    expect(entry.headers()['content-type']).toContain('javascript');

    const files = manifest.exposes.flatMap(({ assets }) => [...assets.js.sync, ...assets.css.sync]);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      expect(file).toMatch(/^assets\/.+-[\w-]{8}\.(js|css)$/);
      const response = await request.get(`/addon-assets/example/${file}`);
      expect(response.ok()).toBe(true);
      expect(response.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
    }
  });
});
