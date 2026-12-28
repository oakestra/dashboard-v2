import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, it, vi } from 'vitest';

import { OneTimeSecretDialog } from './one-time-secret-dialog';

function Created({ onClose }: { onClose: () => void }) {
  const [secret, setSecret] = useState<string | null>('oak_123');
  return (
    <OneTimeSecretDialog
      open={secret !== null}
      onClose={() => {
        setSecret(null);
        onClose();
      }}
      title="API key laptop created"
      description="Paste it into the client's configuration."
      label="API key"
      value={secret ?? ''}
    >
      <p>Then restart the client.</p>
    </OneTimeSecretDialog>
  );
}

it('shows the secret and closes only through its buttons', async () => {
  const user = userEvent.setup();
  const onClose = vi.fn();
  render(<Created onClose={onClose} />);
  const dialog = screen.getByRole('dialog', { name: 'API key laptop created' });
  expect(dialog).toHaveAccessibleDescription("Paste it into the client's configuration.");
  expect(dialog).toHaveTextContent('oak_123');
  expect(dialog).toHaveTextContent('Then restart the client.');
  expect(screen.getByRole('button', { name: 'Copy API key' })).toHaveFocus();

  await user.keyboard('{Escape}');
  // user-event refuses this click, the body has no pointer events under a modal dialog.
  fireEvent.pointerDown(document.querySelector('[data-slot=dialog-overlay]')!);
  expect(onClose).not.toHaveBeenCalled();
  expect(dialog).toHaveTextContent('oak_123');

  await user.click(screen.getByRole('button', { name: 'Done' }));
  expect(onClose).toHaveBeenCalledOnce();
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});

it('keeps its content while it fades out', () => {
  const props = { onClose: vi.fn(), description: 'Copy it.', label: 'API key' };
  // jsdom runs no animations, so pretend there is one that has not ended.
  const original = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    const styles = original(element, pseudo);
    Object.defineProperty(styles, 'animationName', {
      get: () => (element.getAttribute('data-state') === 'closed' ? 'exit' : 'enter'),
    });
    return styles;
  });
  const { rerender } = render(
    <OneTimeSecretDialog open title="Key laptop created" value="oak_123" {...props} />,
  );
  rerender(<OneTimeSecretDialog open={false} title="Key created" value="" {...props} />);
  expect(document.querySelector('[data-slot=dialog-content]')).toHaveTextContent('oak_123');
  expect(document.querySelector('[data-slot=dialog-title]')).toHaveTextContent(
    'Key laptop created',
  );
  vi.restoreAllMocks();
});
