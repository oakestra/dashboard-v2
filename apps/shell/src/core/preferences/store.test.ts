import { describe, expect, it, vi } from 'vitest';

import { createBrowserPreferenceStore, PREFERENCE_PREFIX } from './store';

describe('createBrowserPreferenceStore', () => {
  it('writes below the versioned prefix and notifies listeners of the key', () => {
    localStorage.clear();
    const store = createBrowserPreferenceStore(localStorage);
    const onView = vi.fn();
    const onOther = vi.fn();
    store.subscribe('alice:carbon:view', onView);
    store.subscribe('alice:carbon:other', onOther);

    store.set('alice:carbon:view', '"grid"');
    expect(localStorage.getItem(`${PREFERENCE_PREFIX}alice:carbon:view`)).toBe('"grid"');
    expect(store.get('alice:carbon:view')).toBe('"grid"');
    expect(onView).toHaveBeenCalledOnce();
    expect(onOther).not.toHaveBeenCalled();

    store.set('alice:carbon:view', null);
    expect(store.get('alice:carbon:view')).toBeNull();
  });

  it('follows changes made in another tab', () => {
    localStorage.clear();
    const store = createBrowserPreferenceStore(localStorage);
    const onChange = vi.fn();
    store.subscribe('alice:shell:view', onChange);
    localStorage.setItem(`${PREFERENCE_PREFIX}alice:shell:view`, '"list"');
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: `${PREFERENCE_PREFIX}alice:shell:view`,
        storageArea: localStorage,
      }),
    );
    expect(onChange).toHaveBeenCalledOnce();
    expect(store.get('alice:shell:view')).toBe('"list"');
  });

  it('keeps working in memory when storage refuses the write', () => {
    const broken = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    } as unknown as Storage;
    const store = createBrowserPreferenceStore(broken);
    store.set('k', '1');
    expect(store.get('k')).toBe('1');
  });
});
