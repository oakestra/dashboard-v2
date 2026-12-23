import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { THEME_STORAGE_KEY } from '../src/core/theme/theme';

// vitest runs with apps/shell as the working directory.
const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
const page = new DOMParser().parseFromString(html, 'text/html');
const script = page.querySelector('script:not([src])')!.textContent;

/** Listeners of one run, so one test's boot script does not handle the next test's errors. */
const listeners: [string, EventListener, boolean | undefined][] = [];

function boot() {
  const add = (type: string, listener: EventListener, capture?: boolean) => {
    listeners.push([type, listener, capture]);
    window.addEventListener(type, listener, capture);
  };
  // eslint-disable-next-line @typescript-eslint/no-implied-eval, @typescript-eslint/no-unsafe-call
  new Function('addEventListener', script)(add);
}

const loading = () => document.querySelector<HTMLElement>('[data-boot="loading"]')!;
const failed = () => document.querySelector<HTMLElement>('[data-boot="failed"]')!;

function rejection(reason: unknown) {
  window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason }));
}

beforeEach(() => {
  document.body.innerHTML = page.body.innerHTML;
});

afterEach(() => {
  for (const [type, listener, capture] of listeners.splice(0)) {
    window.removeEventListener(type, listener, capture);
  }
  localStorage.clear();
  document.documentElement.removeAttribute('class');
  document.documentElement.removeAttribute('style');
  document.body.innerHTML = '';
});

describe('the theme before the first paint', () => {
  it.each([
    ['dark', false, true],
    ['light', true, false],
    ['system', true, true],
    [null, true, true],
    [null, false, false],
  ])('stored %s with a dark system %s is dark: %s', (stored, systemDark, dark) => {
    if (stored !== null) localStorage.setItem(THEME_STORAGE_KEY, stored);
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: systemDark } as MediaQueryList);
    boot();
    expect(document.documentElement.classList.contains('dark')).toBe(dark);
    expect(document.documentElement.style.colorScheme).toBe(dark ? 'dark' : 'light');
  });

  it('paints the colours of the design tokens', () => {
    const styles = readFileSync(
      resolve(process.cwd(), '../../packages/ui/src/styles/styles.css'),
      'utf8',
    );
    const css = page.querySelector('style')!.textContent;
    for (const [rule, selector] of [
      [':root', '#boot'],
      ['.dark', '.dark #boot'],
    ] as const) {
      const tokens = styles.slice(styles.indexOf(`\n${rule} {`));
      const own = css.slice(css.indexOf(`${selector} {`));
      expect(/background: (.*);/.exec(own)?.[1]).toBe(/--background: (.*);/.exec(tokens)?.[1]);
      expect(/\bcolor: (.*);/.exec(own)?.[1]).toBe(/--foreground: (.*);/.exec(tokens)?.[1]);
    }
  });
});

describe('a startup that fails', () => {
  it('shows the loading mark until something fails', () => {
    boot();
    expect(loading()).toBeVisible();
    expect(failed()).not.toBeVisible();
  });

  it('offers a reload when a startup chunk cannot be imported', () => {
    boot();
    rejection(new TypeError('Failed to fetch dynamically imported module: /assets/x.js'));
    expect(loading()).not.toBeVisible();
    expect(failed()).toBeVisible();
    expect(failed()).toHaveTextContent('The dashboard could not start');
    expect(failed()).toHaveTextContent('/assets/x.js');
    expect(failed().querySelector('button')).toHaveTextContent('Reload page');
  });

  it('offers a reload when the entry script cannot be loaded', () => {
    boot();
    const entry = document.createElement('script');
    entry.type = 'module';
    entry.src = '/assets/entry.js';
    document.body.append(entry);
    entry.dispatchEvent(new Event('error'));
    expect(failed()).toHaveTextContent('/assets/entry.js');
    expect(failed()).toBeVisible();
  });

  it('ignores a missing image', () => {
    boot();
    document.querySelector('img')!.dispatchEvent(new Event('error'));
    expect(failed()).not.toBeVisible();
  });

  it('leaves errors to the app once it has rendered', () => {
    boot();
    document.getElementById('root')!.innerHTML = '<main>App</main>';
    expect(() => rejection(new Error('late'))).not.toThrow();
    expect(document.body).toHaveTextContent('App');
  });
});
