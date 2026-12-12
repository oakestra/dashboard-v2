import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { MetaList } from './meta-list';
import { PageHeader } from './page-header';

const separators = (root: ParentNode) => root.querySelectorAll('[data-slot="meta-list-separator"]');

describe('MetaList', () => {
  it('separates facts with a hidden middle dot and skips empty ones', () => {
    const { container } = render(
      <MetaList>
        <span>4 services</span>
        {null}
        {false}
        {''}
        <span>0/1 running</span>
      </MetaList>,
    );
    const dots = separators(container);
    expect(dots).toHaveLength(1);
    expect(dots[0]).toHaveAttribute('aria-hidden', 'true');
    expect(dots[0]).toHaveTextContent('·');
    expect(container.firstElementChild).toHaveTextContent('4 services·0/1 running');
  });

  it('opens nested fragments so every fact gets its separator', () => {
    const { container } = render(
      <MetaList>
        <>
          <span>ns</span>
          <>
            <span>Running</span>
            <span>2 services</span>
          </>
        </>
      </MetaList>,
    );
    expect(separators(container)).toHaveLength(2);
  });

  it('renders nothing without facts', () => {
    const { container } = render(<MetaList>{null}</MetaList>);
    expect(container).toBeEmptyDOMElement();
  });

  it('has a small size for item sublines', () => {
    const { container } = render(
      <MetaList size="xs">
        <span>a</span>
      </MetaList>,
    );
    expect(container.firstElementChild).toHaveClass('text-xs');
  });

  it('draws the meta of a page header', () => {
    const { container } = render(
      <PageHeader
        title="Shop"
        meta={
          <>
            <span>shop-ns</span>
            <span>3 services</span>
          </>
        }
      />,
    );
    const meta = container.querySelector('[data-slot="page-header-meta"]');
    expect(meta).not.toBeNull();
    expect(separators(meta!)).toHaveLength(1);
  });
});
