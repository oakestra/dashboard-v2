import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { PageChromeProvider } from './page-chrome';
import { ForbiddenState, NotFoundState } from './page-message';

describe('PageMessage', () => {
  it('names the browser tab only when it is the whole page', () => {
    const setTitle = vi.fn();
    render(
      <PageChromeProvider setTitle={setTitle}>
        <NotFoundState />
        <ForbiddenState standalone />
      </PageChromeProvider>,
    );
    expect(setTitle).toHaveBeenCalledExactlyOnceWith(expect.any(String), 'Access denied', {
      loading: false,
    });
  });
});
