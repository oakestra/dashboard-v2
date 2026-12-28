import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { FilterChips } from './filter-chips';

const OPTIONS = [
  { value: 'running', label: 'Running', count: 3 },
  { value: 'failed', label: 'Failed' },
] as const;

describe('FilterChips', () => {
  it('marks the selected chip and "All" for null', () => {
    const { rerender } = render(
      <FilterChips label="State" options={OPTIONS} value={null} onValueChange={() => {}} />,
    );
    expect(screen.getByRole('group', { name: 'State' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
    rerender(
      <FilterChips label="State" options={OPTIONS} value="failed" onValueChange={() => {}} />,
    );
    expect(screen.getByRole('button', { name: 'Failed' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('reports a new choice and "All" as null, and ignores the active chip', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <FilterChips
        label="State"
        options={OPTIONS}
        value="failed"
        onValueChange={onValueChange}
        allLabel="Any"
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Failed' }));
    expect(onValueChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /Running/ }));
    expect(onValueChange).toHaveBeenLastCalledWith('running');
    await user.click(screen.getByRole('button', { name: 'Any' }));
    expect(onValueChange).toHaveBeenLastCalledWith(null);
  });

  it('does not offer a disabled option', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <FilterChips
        label="State"
        options={[{ value: 'failed', label: 'Failed', disabled: true }]}
        value={null}
        onValueChange={onValueChange}
      />,
    );
    expect(screen.getByRole('button', { name: 'Failed' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Failed' }));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('shows counts', () => {
    render(<FilterChips label="State" options={OPTIONS} value={null} onValueChange={() => {}} />);
    expect(screen.getByRole('button', { name: /^Running\s*3$/ })).toBeInTheDocument();
  });
});
