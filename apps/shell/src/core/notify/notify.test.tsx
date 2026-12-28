import { Toaster, toast } from '@oakestra/ui';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { notify } from './notify';

afterEach(() => {
  act(() => void toast.dismiss());
  vi.useRealTimers();
});

const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe('notify', () => {
  it('runs the action of a toast and closes it', async () => {
    const onClick = vi.fn();
    render(<Toaster />);
    act(() =>
      notify.success('Run started', {
        description: 'It takes a minute.',
        action: { label: 'Open run', onClick },
      }),
    );
    expect(await screen.findByText('It takes a minute.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open run' }));
    expect(onClick).toHaveBeenCalledExactlyOnceWith();
    await waitFor(() => expect(screen.queryByText('Run started')).not.toBeInTheDocument());
  });

  it('keeps a toast with an action longer', () => {
    vi.useFakeTimers();
    render(<Toaster />);
    act(() => {
      notify.info('Plain');
      notify.info('With action', { action: { label: 'Open', onClick: () => {} } });
    });
    wait(100);
    wait(6000);
    wait(1000);
    expect(screen.queryByText('Plain')).not.toBeInTheDocument();
    expect(screen.getByText('With action')).toBeInTheDocument();
    wait(5000);
    wait(1000);
    expect(screen.queryByText('With action')).not.toBeInTheDocument();
  });

  it('drops the button when a toast without one takes its place', async () => {
    render(<Toaster />);
    act(() => notify.info('Running', { id: 'run', action: { label: 'Stop', onClick: () => {} } }));
    expect(await screen.findByRole('button', { name: 'Stop' })).toBeInTheDocument();
    act(() => notify.success('Done', { id: 'run' }));
    expect(await screen.findByText('Done')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop' })).not.toBeInTheDocument();
  });
});
