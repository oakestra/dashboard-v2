import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { Button } from '../components/button';
import { ConfirmDialog } from '../components/confirm-dialog';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '../components/dialog';
import { PageChromeProvider } from '../components/page-chrome';
import { RowMenu, RowMenuItem } from '../components/row-menu';
import { Sheet, SheetContent, SheetTitle } from '../components/sheet';

function Overlay({ kind }: { kind: 'dialog' | 'sheet' | 'conditional' }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Edit</Button>
      {kind === 'sheet' ? (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent aria-describedby={undefined}>
            <SheetTitle>Overlay</SheetTitle>
          </SheetContent>
        </Sheet>
      ) : kind === 'dialog' || open ? (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent aria-describedby={undefined}>
            <DialogTitle>Overlay</DialogTitle>
            {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
            <input aria-label="Name" autoFocus />
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}

const page = () => screen.getByTestId('page');

function Rows() {
  const [rows, setRows] = useState(['shop', 'blog']);
  const [deleting, setDeleting] = useState<string | null>(null);
  return (
    <PageChromeProvider focusFallback={() => document.getElementById('page')}>
      <div id="page" data-testid="page" tabIndex={-1}>
        {rows.map((row) => (
          <RowMenu key={row} label={`Actions for ${row}`}>
            <RowMenuItem onSelect={() => setDeleting(row)}>Delete</RowMenuItem>
          </RowMenu>
        ))}
        <ConfirmDialog
          open={deleting !== null}
          onOpenChange={(open) => !open && setDeleting(null)}
          title={`Delete ${deleting}?`}
          confirmLabel="Delete"
          onConfirm={() => {
            setRows((current) => current.filter((row) => row !== deleting));
            setDeleting(null);
          }}
        />
      </div>
    </PageChromeProvider>
  );
}

async function openRowDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Actions for shop' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
  await screen.findByRole('alertdialog');
}

describe('focus after an overlay closes', () => {
  it.each(['dialog', 'sheet', 'conditional'] as const)(
    'goes back to the button that opened it (%s)',
    async (kind) => {
      const user = userEvent.setup();
      render(<Overlay kind={kind} />);
      await user.click(screen.getByRole('button', { name: 'Edit' }));
      await screen.findByRole('dialog');
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.getByRole('button', { name: 'Edit' })).toHaveFocus());
    },
  );

  it('goes back to the row menu the dialog was opened from', async () => {
    const user = userEvent.setup();
    render(<Rows />);
    await openRowDialog(user);
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Actions for shop' })).toHaveFocus(),
    );
  });

  it('goes to the page when what opened it was deleted', async () => {
    const user = userEvent.setup();
    render(<Rows />);
    await openRowDialog(user);
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.queryByRole('button', { name: 'Actions for shop' })).not.toBeInTheDocument();
    await waitFor(() => expect(page()).toHaveFocus());
  });

  it('leaves an overlay with a trigger to Radix when nothing had focus before', async () => {
    const user = userEvent.setup();
    render(
      <Dialog>
        <DialogTrigger>Open</DialogTrigger>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Overlay</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    // Safari does not focus a button on click; element.click() does the same here.
    act(() => screen.getByRole('button', { name: 'Open' }).click());
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus());
  });
});
