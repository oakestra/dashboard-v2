import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Fact, FactList } from './fact-list';

describe('FactList', () => {
  it('keeps the two-column grid by default and skips empty facts', () => {
    const { container } = render(
      <FactList>
        <Fact label="Name">edge</Fact>
        <Fact label="Empty">{''}</Fact>
      </FactList>,
    );
    const list = container.querySelector('dl');
    expect(list).not.toHaveAttribute('data-layout');
    expect(list?.className).toContain('grid-cols-[auto_minmax(0,1fr)]');
    expect(screen.queryByText('Empty')).not.toBeInTheDocument();
    expect(list?.children).toHaveLength(2);
  });

  it('applies a fixed label width in the columns layout', () => {
    const { container } = render(
      <FactList layout="columns" labelWidth="6rem">
        <Fact label="Name">edge</Fact>
      </FactList>,
    );
    expect(container.querySelector('dl')?.style.gridTemplateColumns).toBe('6rem minmax(0px, 1fr)');
  });

  it.each(['grid', 'inline'] as const)('wraps each fact of the %s layout', (layout) => {
    const { container } = render(
      <FactList layout={layout}>
        <Fact label="Name">edge</Fact>
        <Fact label="Gone">{null}</Fact>
      </FactList>,
    );
    expect(container.querySelector('dl')).toHaveAttribute('data-layout', layout);
    expect(container.querySelectorAll('[data-slot="fact"]')).toHaveLength(1);
    expect(screen.getByText('edge').tagName).toBe('DD');
  });

  it.each([
    ['sm', '7rem minmax(0px, 1fr)'],
    ['lg', '12rem minmax(0px, 1fr)'],
    ['auto', 'max-content minmax(0px, 1fr)'],
  ] as const)('takes the label width %s in the rows layout', (labelWidth, columns) => {
    const { container } = render(
      <FactList labelWidth={labelWidth}>
        <Fact label="Name">edge</Fact>
      </FactList>,
    );
    const list = container.querySelector('dl');
    expect(list?.style.gridTemplateColumns).toBe(columns);
    expect(list?.className).not.toContain('grid-cols-[auto_minmax(0,1fr)]');
  });

  it('keeps rich values in the value cell', () => {
    render(
      <FactList>
        <Fact label="Image">
          <span>
            <code>nginx:1</code>
            <button type="button">Copy image</button>
          </span>
        </Fact>
        <Fact label="Docs">
          <a href="/docs">Read</a>
        </Fact>
      </FactList>,
    );
    expect(screen.getByRole('button', { name: 'Copy image' }).closest('dd')).not.toBeNull();
    expect(screen.getByRole('link', { name: 'Read' }).closest('dd')).not.toBeNull();
  });
});
