import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { CHART_HEIGHT_VARIABLE, chartHeightClassName } from '../lib/chart-height';
import { ChartCard } from './chart-card';

describe('ChartCard', () => {
  it('renders the chart in an area of the default height', () => {
    const { container } = render(<ChartCard title="Load">chart</ChartCard>);
    expect(screen.getByText('chart')).toBeInTheDocument();
    expect(container.querySelector('[data-slot="chart-card-area"]')).toHaveStyle({
      height: '240px',
    });
  });

  it('does not stretch to its container, so it can sit in a page column', () => {
    const { container } = render(<ChartCard title="Load">chart</ChartCard>);
    const frame = container.querySelector('[data-slot=widget-frame]');
    expect(frame).toHaveClass('h-auto');
    expect(frame).not.toHaveClass('h-full');
  });

  it('shows the empty label at the requested height', () => {
    const { container } = render(
      <ChartCard title="Load" empty height={120}>
        chart
      </ChartCard>,
    );
    expect(screen.getByText('No data yet')).toBeInTheDocument();
    expect(screen.queryByText('chart')).not.toBeInTheDocument();
    expect(container.querySelector('[data-slot="chart-card-area"]')).toHaveStyle({
      height: '120px',
    });
  });

  it('hands its height to the chart in it', () => {
    const { container } = render(<ChartCard title="Load" height={120} />);
    const area = container.querySelector<HTMLElement>('[data-slot="chart-card-area"]');
    expect(area?.style.getPropertyValue(CHART_HEIGHT_VARIABLE)).toBe('120px');
    expect(chartHeightClassName).toContain(`var(${CHART_HEIGHT_VARIABLE},`);
  });

  it('prefers the skeleton over the empty text while loading', () => {
    render(
      <ChartCard title="Load" loading empty emptyLabel="Nothing">
        chart
      </ChartCard>,
    );
    expect(screen.queryByText('Nothing')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Load' })).toHaveAttribute('aria-busy', 'true');
  });
});
