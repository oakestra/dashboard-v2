import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { CodeBlock, InlineCode } from './code-block';

describe('CodeBlock', () => {
  it('shows the code, the title and the language label', () => {
    render(<CodeBlock code={'kubectl get pods'} title="Install" language="bash" />);
    expect(screen.getByText('kubectl get pods')).toBeInTheDocument();
    expect(screen.getByText('Install')).toBeInTheDocument();
    expect(screen.getByText('bash')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy Install' })).toBeInTheDocument();
  });

  it('can leave out the copy button and the header', () => {
    const { container } = render(<CodeBlock code="x" copy={false} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(container.querySelector('figcaption')).toBeNull();
  });

  it('wraps and limits the height on request', () => {
    render(<CodeBlock code="long" wrap maxHeight={120} />);
    const pre = screen.getByText('long').closest('pre');
    expect(pre).toHaveClass('whitespace-pre-wrap');
    expect(pre).toHaveStyle({ maxHeight: '120px' });
  });
});

describe('InlineCode', () => {
  it('renders a code element', () => {
    render(<InlineCode>--flag</InlineCode>);
    expect(screen.getByText('--flag').tagName).toBe('CODE');
  });
});
