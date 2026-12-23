import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { LogsCard } from './LogsCard';

describe('<LogsCard>', () => {
  it('shows the output with copy and download', () => {
    render(<LogsCard logs="start worker process" filename="web.log" updatedAt={Date.now()} />);
    const card = screen.getByRole('region', { name: 'Logs' });
    expect(within(card).getByRole('region', { name: 'Log output' })).toHaveTextContent(
      'start worker process',
    );
    expect(within(card).getByRole('button', { name: 'Copy log output' })).toBeVisible();
    expect(within(card).getByRole('button', { name: 'Download log output' })).toBeVisible();
    expect(within(card).getAllByText(/^Updated/)).toHaveLength(1);
  });

  it('says when it last looked while there is no output', () => {
    render(<LogsCard logs="" filename="web.log" updatedAt={Date.now()} />);
    expect(screen.getByText('No logs yet')).toBeVisible();
    expect(screen.getByText(/^Updated/)).toBeVisible();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
