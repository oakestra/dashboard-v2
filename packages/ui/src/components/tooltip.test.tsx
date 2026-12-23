import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './tooltip';

const hint = (
  <Tooltip>
    <TooltipTrigger>Refresh</TooltipTrigger>
    <TooltipContent>Refresh now</TooltipContent>
  </Tooltip>
);

const hover = () =>
  fireEvent.pointerMove(screen.getByRole('button', { name: 'Refresh' }), { pointerType: 'mouse' });
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe('Tooltip', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('works without a provider, after the usual delay', () => {
    render(hint);
    hover();
    wait(299);
    expect(screen.queryByRole('tooltip')).toBeNull();
    wait(1);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Refresh now');
  });

  it('takes the timing of the provider above it', () => {
    render(<TooltipProvider delayDuration={1000}>{hint}</TooltipProvider>);
    hover();
    wait(999);
    expect(screen.queryByRole('tooltip')).toBeNull();
    wait(1);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });
});
