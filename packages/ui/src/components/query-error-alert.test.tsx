import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { QueryErrorAlert } from './query-error-alert';

describe('QueryErrorAlert', () => {
  it('retries on Try again', async () => {
    const onRetry = vi.fn();
    render(
      <QueryErrorAlert title="Could not load" error={new Error('Timed out.')} onRetry={onRetry} />,
    );
    expect(screen.getByText('Timed out.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('shows the button busy while the retry is pending', () => {
    render(<QueryErrorAlert title="Could not load" error={null} onRetry={() => {}} pending />);
    const button = screen.getByRole('button', { name: 'Try again' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
  });
});
