import type { ContributedAction } from '@oakestra/dashboard-sdk';
import { RowMenu } from '@oakestra/ui';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { ContributedMenuItems } from './ContributedMenuItems';

it('shows why an action is disabled and does not run it', async () => {
  const select = vi.fn();
  const action: ContributedAction = {
    key: 'flops:export',
    label: 'Export',
    destructive: false,
    source: { kind: 'addon', id: 'flops', label: 'Flops', remote: false },
    select,
  };
  render(
    <RowMenu label="More actions">
      <ContributedMenuItems
        actions={[action, { ...action, key: 'flops:scan', label: 'Scan', disabledReason: 'Busy' }]}
      />
    </RowMenu>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'More actions' }));

  const scan = await screen.findByRole('menuitem', { name: /Scan/ });
  expect(scan).toHaveAttribute('aria-disabled', 'true');
  expect(scan).toHaveTextContent('Busy');
  fireEvent.click(scan);
  expect(select).not.toHaveBeenCalled();

  await userEvent.click(screen.getByRole('menuitem', { name: 'Export' }));
  expect(select).toHaveBeenCalledOnce();
});
