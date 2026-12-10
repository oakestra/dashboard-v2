import { render, screen } from '@testing-library/react';
import { PlayIcon } from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { Button } from './button';

describe('Button', () => {
  it('replaces the leading icon with a spinner while loading', () => {
    render(
      <Button loading>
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
      <Button loading>
        <span>Save</span>
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button.firstElementChild?.tagName.toLowerCase()).toBe('svg');
    expect(button).toHaveTextContent('Save');
  });

  it('is an ordinary button without loading', () => {
    render(<Button>Save</Button>);
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toBeEnabled();
    expect(button).not.toHaveAttribute('aria-busy');
    expect(button.querySelector('svg')).toBeNull();
  });

  it('ignores loading with asChild', () => {
    render(
      <Button asChild loading>
        <a href="/docs">Docs</a>
      </Button>,
    );
    const link = screen.getByRole('link', { name: 'Docs' });
    expect(link).not.toHaveAttribute('aria-busy');
    expect(link.querySelector('svg')).toBeNull();
  });
});
