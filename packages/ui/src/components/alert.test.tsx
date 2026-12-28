import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Alert, AlertTitle } from './alert';

describe('Alert', () => {
  it.each(['destructive', 'warning'] as const)('interrupts for %s', (variant) => {
    render(<Alert variant={variant}>Text</Alert>);
    expect(screen.getByRole('alert')).toHaveTextContent('Text');
  });

  it.each(['success', 'info'] as const)('announces %s politely', (variant) => {
    render(<Alert variant={variant}>Text</Alert>);
    expect(screen.getByRole('status')).toHaveTextContent('Text');
  });

  it('is plain content by default, with an overridable role', () => {
    const { rerender } = render(<Alert>Text</Alert>);
    expect(screen.getByText('Text')).not.toHaveAttribute('role');
    rerender(<Alert role="note">Text</Alert>);
    expect(screen.getByRole('note')).toBeInTheDocument();
  });

  it('does not cut off a long title', () => {
    render(<AlertTitle>Could not load the services of this application</AlertTitle>);
    expect(screen.getByText(/Could not load/).className).not.toContain('line-clamp');
  });
});
