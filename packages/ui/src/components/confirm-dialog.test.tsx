import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './confirm-dialog';

const base = { open: true, onOpenChange: () => {}, onConfirm: () => {}, title: 'Delete pool?' };

describe('ConfirmDialog', () => {
  it('shows the pending label on the disabled confirm button', () => {
    render(<ConfirmDialog {...base} confirmLabel="Delete" pending pendingLabel="Deleting..." />);
    const confirm = screen.getByRole('button', { name: 'Deleting...' });
    expect(confirm).toBeDisabled();
    expect(confirm).toHaveAttribute('aria-busy', 'true');
    expect(confirm.querySelector('svg')).toHaveClass('animate-spin');
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  });

  it('renders the failure reason and keeps the action available', () => {
    render(<ConfirmDialog {...base} confirmLabel="Delete" error="The pool still has runners." />);
    expect(screen.getByRole('alert')).toHaveTextContent('The pool still has runners.');
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();
  });

  describe('while it fades out', () => {
    // jsdom runs no animations, and Radix unmounts at once without one. Naming a different
    // animation per state makes it wait for an animationend that never comes.
    function keepMountedOnClose() {
      const original = window.getComputedStyle.bind(window);
      vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
        const style = original(element, pseudo);
        return new Proxy(style, {
          get: (target, key) =>
            key === 'animationName'
              ? `${element.getAttribute('data-state')}`
              : (Reflect.get(target, key) as unknown),
        });
      });
    }

    it('keeps the text it had while open and does not confirm twice', async () => {
      keepMountedOnClose();
      const onConfirm = vi.fn();
      const { rerender } = render(
        <ConfirmDialog
          {...base}
          title="Delete shop?"
          confirmLabel="Delete"
          onConfirm={onConfirm}
        />,
      );
      rerender(
        <ConfirmDialog
          {...base}
          open={false}
          title="Delete application?"
          confirmLabel="Delete"
          onConfirm={onConfirm}
        />,
      );
      expect(screen.getByText('Delete shop?')).toBeInTheDocument();
      expect(screen.queryByText('Delete application?')).not.toBeInTheDocument();
      await userEvent
        .setup({ pointerEventsCheck: 0 })
        .click(screen.getByText('Delete', { selector: 'button' }));
      expect(onConfirm).not.toHaveBeenCalled();
    });
  });
});
