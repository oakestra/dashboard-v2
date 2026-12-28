import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { JsonViewer } from './json-viewer';

it('takes its height limit as a CSS length', () => {
  const { rerender } = render(<JsonViewer data={{ a: 1 }} />);
  const text = () => screen.getByText(/"a": 1/).parentElement;
  expect(text()?.style.maxHeight).toBe('24rem');

  rerender(<JsonViewer data={{ a: 1 }} maxHeight="32rem" />);
  expect(text()?.style.maxHeight).toBe('32rem');
});
