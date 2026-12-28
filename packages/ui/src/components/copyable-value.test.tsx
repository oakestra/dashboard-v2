import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';

import { CopyableValue } from './copyable-value';

it('shows the value with its full text as title and copies it', async () => {
  const user = userEvent.setup();
  const id = '64a1f0c2e4b0a1b2c3d4e5f6';
  render(<CopyableValue value={id} label="Copy worker ID" />);
  expect(screen.getByText(id)).toHaveAttribute('title', id);
  await user.click(screen.getByRole('button', { name: 'Copy worker ID' }));
  expect(await navigator.clipboard.readText()).toBe(id);
  expect(await screen.findByRole('button', { name: 'Copied' })).toBeVisible();
});
