import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { WidgetFrame } from './widget-frame';

describe('WidgetFrame', () => {
  it('renders title, actions, body and footer in a labelled region', () => {
    render(
      <WidgetFrame
        title="CPU"
        description="Last hour"
        actions={<button>More</button>}
        footer="foot"
      >
        body
      </WidgetFrame>,
    );
    expect(screen.getByRole('region', { name: 'CPU' })).toHaveClass('h-full');
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('CPU');
    expect(screen.getByRole('button', { name: 'More' })).toBeInTheDocument();
    expect(screen.getByText('body')).toBeInTheDocument();
    expect(screen.getByText('foot')).toBeInTheDocument();
  });

  it('shows a skeleton instead of the children while loading', () => {
    const { container } = render(
      <WidgetFrame title="CPU" loading>
        body
      </WidgetFrame>,
    );
    expect(screen.queryByText('body')).not.toBeInTheDocument();
    expect(container.querySelector('[data-slot="widget-frame-skeleton"]')).not.toBeNull();
  });
});
