import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { Dialog, DialogContent, DialogTitle } from './dialog';

function renderDialog(dismissible?: boolean) {
  const onOpenChange = vi.fn();
  render(
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent dismissible={dismissible} aria-describedby={undefined}>
        <DialogTitle>New user</DialogTitle>
      </DialogContent>
    </Dialog>,
  );
  const overlay = document.querySelector('[data-slot="dialog-overlay"]')!;
  return { onOpenChange, overlay };
}

describe('DialogContent dismissible', () => {
  it('closes on Escape and on a click beside it by default', async () => {
    const user = userEvent.setup();
    const { onOpenChange, overlay } = renderDialog();
    await user.keyboard('{Escape}');
    await user.click(overlay);
    expect(onOpenChange).toHaveBeenCalledTimes(2);
  });

  it('closes only through its buttons when it is not dismissible', async () => {
    const user = userEvent.setup();
    const { onOpenChange, overlay } = renderDialog(false);
    await user.keyboard('{Escape}');
    await user.click(overlay);
    expect(onOpenChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });
});
