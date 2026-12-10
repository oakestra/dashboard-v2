import { render, screen } from '@testing-library/react';
import { InboxIcon } from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { EmptyState } from './empty-state';

describe('EmptyState', () => {
  it('has no frame and the large padding by default', () => {
    render(<EmptyState data-testid="empty" title="No pools yet" />);
    const root = screen.getByTestId('empty');
    expect(root).toHaveClass('py-12');
    expect(root).not.toHaveClass('border-dashed');
    expect(screen.getByRole('heading', { name: 'No pools yet' })).toBeInTheDocument();
  });

  it('draws a dashed frame and a compact size on request', () => {
    render(
      <EmptyState data-testid="empty" title="No data" icon={<InboxIcon />} framed size="sm" />,
    );
    const root = screen.getByTestId('empty');
    expect(root).toHaveClass('border', 'border-dashed', 'py-6');
    expect(root).toHaveAttribute('data-size', 'sm');
  });
});
