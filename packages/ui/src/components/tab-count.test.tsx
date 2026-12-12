import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TabCount } from './tab-count';
import { TabNav, TabNavLink } from './tab-nav';

describe('TabCount', () => {
  it('shows the count as part of the tab name', () => {
    render(
      <TabNav aria-label="Sections">
        <TabNavLink href="/a">
          Installed
          <TabCount count={3} />
        </TabNavLink>
      </TabNav>,
    );
    expect(screen.getByRole('link', { name: 'Installed3' })).toBeInTheDocument();
  });

  it('adds a warning marker that is read out', () => {
    const { container } = render(<TabCount count={2} tone="warning" toneLabel="Needs a look" />);
    expect(container.querySelector('[data-slot="status-dot"]')).toHaveAttribute(
      'data-tone',
      'warning',
    );
    expect(screen.getByText('Needs a look')).toHaveClass('sr-only');
  });

  it('can show the marker without a number', () => {
    const { container } = render(<TabCount tone="warning" />);
    expect(container).toHaveTextContent('Needs attention');
    expect(container.querySelector('.tabular-nums')).toBeNull();
  });
});
