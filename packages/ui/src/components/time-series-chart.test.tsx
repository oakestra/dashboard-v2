import { render, screen, waitFor } from '@testing-library/react';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { chartHeightClassName } from '../lib/chart-height';
import { TimeSeriesChart, toRows } from './time-series-chart';
import { byteTicks, timeTicks, valueAxis } from './time-series-plot';

const data = [
  { timestamp: new Date('2026-03-01T10:00:00Z'), value: 10 },
  { timestamp: new Date('2026-03-01T10:05:00Z'), value: 42.5 },
];

// The drawing is a lazy chunk, so it is there one step after the figure.
const drawn = (container: HTMLElement) =>
  waitFor(() => expect(container.querySelector('.recharts-surface')).not.toBeNull());

describe('TimeSeriesChart', () => {
  // First, while the lazy chunk has not been loaded yet.
  it('has its name, its numbers and its height before the drawing is loaded', async () => {
    const { container } = render(
      <TimeSeriesChart label="CPU usage" unit="percent" data={data} showLabel />,
    );
    expect(container.querySelector('[data-slot="chart"]')).toBeNull();
    expect(screen.getByRole('figure', { name: 'CPU usage' })).toHaveTextContent('latest 42.5%');
    expect(screen.getByText('CPU usage')).toBeVisible();
    expect(container.querySelector('[data-slot="skeleton"]')).toHaveClass(chartHeightClassName);
    await waitFor(() =>
      expect(container.querySelector('[data-slot="chart"]')).toHaveClass(chartHeightClassName),
    );
    expect(container.querySelector('[data-slot="skeleton"]')).toBeNull();
  });

  it('is offered by an entry that imports Recharts nowhere statically', () => {
    const seen = new Set<string>();
    const visit = (file: string) => {
      if (seen.has(file)) return;
      seen.add(file);
      const source = readFileSync(file, 'utf8');
      for (const [statement, target = ''] of source.matchAll(
        /^(?:import|export)\b[^;]*?from '([^']+)';/gm,
      )) {
        if (/^(?:import|export) type\b/.test(statement)) continue;
        expect(target, file).not.toBe('recharts');
        if (!target.startsWith('.')) continue;
        const path = join(file, '..', target);
        const found = ['.ts', '.tsx'].map((extension) => path + extension).find(existsSync);
        if (found) visit(found);
      }
    };
    visit(join(import.meta.dirname, '../chart.ts'));
    // Proves that the walk went below the entry.
    expect([...seen].some((file) => file.endsWith('time-series-chart.tsx'))).toBe(true);
  });

  // Without it Recharts keeps the initial size instead of measuring 0x0, where it draws nothing.
  beforeEach(() => vi.stubGlobal('ResizeObserver', undefined));
  afterEach(() => vi.unstubAllGlobals());

  it.each(['area', 'line'] as const)(
    'renders a %s chart with a name and a summary',
    async (variant) => {
      const { container } = render(
        <TimeSeriesChart label="CPU usage" unit="percent" variant={variant} data={data} />,
      );
      expect(screen.getByRole('figure', { name: 'CPU usage' })).toHaveTextContent(
        'latest 42.5%, lowest 10%, highest 42.5%',
      );
      await drawn(container);
    },
  );

  it('says that there is no data instead of drawing empty axes', () => {
    const { container, rerender } = render(<TimeSeriesChart label="Memory" data={[]} showLabel />);
    expect(screen.getByText('No data yet')).toBeVisible();
    expect(screen.getByText('Memory')).toBeVisible();
    expect(container.querySelector('[data-slot="chart"]')).toBeNull();

    rerender(
      <TimeSeriesChart
        label="Memory"
        data={[{ timestamp: 1000, value: null }]}
        emptyLabel="The worker sent nothing"
      />,
    );
    expect(screen.getByText('The worker sent nothing')).toBeVisible();
  });

  const linePath = (container: HTMLElement, index = 0) =>
    container.querySelectorAll('.recharts-line-curve')[index]?.getAttribute('d') ?? '';
  const minutes = (values: (number | null)[]) =>
    values.map((value, index) => ({ timestamp: index * 60_000, value }));

  it('breaks the line at null and NaN, and still shows a sample between two gaps', async () => {
    const { container } = render(
      <TimeSeriesChart
        label="CPU"
        unit="bytes"
        variant="line"
        data={minutes([1, 2, null, 4, NaN, 6, 7])}
      />,
    );
    await drawn(container);
    // Every stretch starts with its own "move to".
    expect(linePath(container).match(/M/g)).toHaveLength(3);
    expect(container.querySelectorAll('circle')).toHaveLength(1);
    expect(screen.getByRole('figure')).toHaveTextContent('latest 7 B, lowest 1 B, highest 7 B');
  });

  it('draws newest-first data like oldest-first data', async () => {
    const points = minutes([10, 20, 30]);
    const { container, rerender } = render(
      <TimeSeriesChart label="CPU" variant="line" data={points} />,
    );
    await drawn(container);
    const path = linePath(container);
    expect(path).not.toBe('');
    rerender(<TimeSeriesChart label="CPU" variant="line" data={points.toReversed()} />);
    expect(linePath(container)).toBe(path);
    expect(screen.getByRole('figure')).toHaveTextContent('latest 30');
  });

  it('draws several series with different timestamps, a legend and a summary each', async () => {
    const { container } = render(
      <TimeSeriesChart
        label="CPU per worker"
        unit="percent"
        variant="line"
        series={[
          { key: 'node.1', label: 'Worker 1', data: minutes([10, 20, 30]) },
          {
            key: 'node.2',
            label: 'Worker 2',
            data: [
              { timestamp: 0, value: 40 },
              { timestamp: 120_000, value: 50 },
            ],
          },
        ]}
      />,
    );
    await drawn(container);
    expect(linePath(container, 1).match(/M/g)).toHaveLength(1);
    const items = screen.getAllByRole('listitem').map((item) => item.textContent);
    expect(items).toContain('Worker 1: latest 30%, lowest 10%, highest 30%');
    expect(items).toContain('Worker 2: latest 50%, lowest 40%, highest 50%');
    expect(container.querySelector('.recharts-legend-wrapper')).toHaveTextContent(
      'Worker 1Worker 2',
    );
  });

  it('stacks areas, with an axis that reaches the sum and a missing sample as 0', async () => {
    const { container } = render(
      <TimeSeriesChart
        label="Traffic by model"
        unit="bytes"
        stacked
        // Not used for a stack.
        variant="line"
        series={[
          { key: 'a', label: 'A', data: minutes([300, 300, 300]) },
          { key: 'b', label: 'B', data: minutes([300]) },
        ]}
      />,
    );
    await drawn(container);
    const areas = container.querySelectorAll('.recharts-area-area');
    expect(areas).toHaveLength(2);
    expect(areas[1]).toHaveAttribute('fill', 'var(--color-s1)');
    const ticks = [...container.querySelectorAll('.recharts-yAxis-tick-labels text')];
    expect(ticks.at(-1)).toHaveTextContent('750 B');
    // The summary has what was measured only.
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toContain(
      'B: latest 300 B, lowest 300 B, highest 300 B',
    );
  });

  it('says that there is no data in an empty stack', () => {
    render(
      <TimeSeriesChart
        label="Traffic"
        stacked
        series={[{ key: 'a', label: 'A', data: minutes([null, null]) }]}
      />,
    );
    expect(screen.getByText('No data yet')).toBeVisible();
  });

  it('picks round, uniquely labelled ticks for short and long windows', () => {
    const start = Date.parse('2026-03-01T10:20:10Z');

    const short = timeTicks(start, start + 3 * 60_000);
    expect(short.ticks.length).toBeGreaterThan(1);
    expect(short.ticks.length).toBeLessThanOrEqual(5);
    expect(new Set(short.ticks.map(short.format)).size).toBe(short.ticks.length);
    for (const tick of short.ticks) expect(tick % 60_000).toBe(0);

    const seconds = timeTicks(start, start + 40_000);
    expect(new Set(seconds.ticks.map(seconds.format)).size).toBe(seconds.ticks.length);

    const week = timeTicks(start, start + 7 * 86_400_000);
    expect(week.ticks.length).toBeLessThanOrEqual(5);
    expect(new Set(week.ticks.map(week.format)).size).toBe(week.ticks.length);

    expect(timeTicks(start, start).ticks).toEqual([start]);
  });
});

describe('byteTicks', () => {
  const MB = 1024 ** 2;

  it('lands on round binary values that cover the maximum', () => {
    expect(byteTicks(7.4 * MB)).toEqual([0, 2 * MB, 4 * MB, 6 * MB, 8 * MB]);
  });

  it('leaves an all-zero series to the chart', () => {
    expect(byteTicks(0)).toBeUndefined();
  });
});

describe('toRows', () => {
  it('marks what was measured and never bridges a gap', () => {
    const rows = toRows([
      [
        { timestamp: 0, value: 1 },
        { timestamp: 2, value: null },
        { timestamp: 4, value: 5 },
      ],
      [1, 3, 4].map((timestamp) => ({ timestamp, value: timestamp })),
    ]);
    expect(rows.map((row) => row.values)).toEqual([
      [1, null],
      [null, 1],
      [null, 2],
      [null, 3],
      [5, 4],
    ]);
    expect(rows.map((row) => row.measured[1])).toEqual([false, true, false, true, true]);
  });
});

describe('toRows of a stack', () => {
  it('takes a missing sample and a gap for 0, never for a value between its neighbours', () => {
    const rows = toRows(
      [
        [0, 2, 4].map((timestamp) => ({ timestamp, value: 10 })),
        [
          { timestamp: 0, value: 6 },
          { timestamp: 1, value: null },
          { timestamp: 4, value: 6 },
        ],
      ],
      true,
    );
    expect(rows.map((row) => row.values)).toEqual([
      [10, 6],
      [0, 0],
      [10, 0],
      [10, 6],
    ]);
    expect(rows.map((row) => row.measured[1])).toEqual([true, false, false, true]);
  });
});

describe('valueAxis', () => {
  it('gives percent a floor of 10 and a round top', () => {
    expect(valueAxis('percent', [0.2, 0.4]).domain).toEqual([0, 10]);
    expect(valueAxis('percent', [55]).domain).toEqual([0, 60]);
    expect(valueAxis('percent', [130])).toEqual({});
  });

  it('takes a domain from the caller, with binary ticks inside a byte capacity', () => {
    expect(valueAxis('percent', [3], [0, 100])).toEqual({ domain: [0, 100] });
    expect(valueAxis('bytes', [100], [0, 3 * 1024])).toEqual({
      domain: [0, 3072],
      ticks: [0, 1024, 2048, 3072],
    });
  });

  it('leaves negative values to Recharts', () => {
    expect(valueAxis('percent', [-5, 5])).toEqual({});
  });
});
