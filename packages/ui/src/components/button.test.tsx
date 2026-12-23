import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PlayIcon } from 'lucide-react';
import type * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Button } from './button';

describe('Button', () => {
  it('replaces the leading icon with a spinner while pending', () => {
    render(
      <Button pending>
        <PlayIcon data-testid="play" aria-hidden />
        Deploy
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Deploy' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByTestId('play')).not.toBeInTheDocument();
    expect(button.querySelectorAll('svg')).toHaveLength(1);
    expect(button.querySelector('svg')).toHaveClass('animate-spin');
  });

  it('puts the spinner before a label without an icon and keeps a text span', () => {
    render(
      <Button pending>
        <span>Save</span>
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button.firstElementChild?.tagName.toLowerCase()).toBe('svg');
    expect(button).toHaveTextContent('Save');
  });

  it('is an ordinary button without pending', () => {
    render(<Button>Save</Button>);
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toBeEnabled();
    expect(button).not.toHaveAttribute('aria-busy');
    expect(button.querySelector('svg')).toBeNull();
  });

  it('ignores pending with asChild', () => {
    render(
      <Button asChild pending>
        <a href="/docs">Docs</a>
      </Button>,
    );
    const link = screen.getByRole('link', { name: 'Docs' });
    expect(link).not.toHaveAttribute('aria-busy');
    expect(link.querySelector('svg')).toBeNull();
  });

  it('submits the surrounding form only with type="submit"', async () => {
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button>Test connection</Button>
        <Button type="submit">Save</Button>
      </form>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Test connection' }));
    expect(onSubmit).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('puts no type on a link', () => {
    render(
      <Button asChild>
        <a href="/docs">Docs</a>
      </Button>,
    );
    expect(screen.getByRole('link', { name: 'Docs' })).not.toHaveAttribute('type');
  });
});
