import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CopyButton } from '../components/copy-button';
import { Dialog, DialogContent, DialogTitle } from '../components/dialog';
import { copyText } from './clipboard';

function setClipboard(value: Partial<Clipboard> | undefined) {
  Object.defineProperty(navigator, 'clipboard', { value, configurable: true });
}

describe('copyText', () => {
  let copied: { text: string; parent: Element | null } | undefined;
  const execCommand = vi.fn();

  beforeEach(() => {
    copied = undefined;
    execCommand.mockImplementation(() => {
      const field = document.activeElement as HTMLTextAreaElement;
      copied = {
        text: field.value.slice(field.selectionStart, field.selectionEnd),
        parent: field.parentElement,
      };
      return true;
    });
    // jsdom has none.
    Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true });
  });
  afterEach(() => {
    Reflect.deleteProperty(document, 'execCommand');
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('uses the clipboard of a secure page', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });
    await expect(copyText('token')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('token');
    expect(execCommand).not.toHaveBeenCalled();
  });

  it.each([
    ['without a clipboard', undefined],
    ['when the clipboard refuses', { writeText: () => Promise.reject(new Error('denied')) }],
  ])('copies through a selection %s', async (_case, clipboard) => {
    setClipboard(clipboard);
    await expect(copyText('token')).resolves.toBe(true);
    expect(copied?.text).toBe('token');
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('reports a copy that did not work', async () => {
    setClipboard(undefined);
    execCommand.mockReturnValue(false);
    await expect(copyText('token')).resolves.toBe(false);
  });

  it('works from a CopyButton in a dialog over plain HTTP', async () => {
    const user = userEvent.setup();
    setClipboard(undefined);
    const onCopied = vi.fn();
    render(
      <Dialog open>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>New user</DialogTitle>
          <CopyButton value="secret" label="Copy password" onCopied={onCopied} />
        </DialogContent>
      </Dialog>,
    );
    await user.click(screen.getByRole('button', { name: 'Copy password' }));
    expect(copied).toEqual({ text: 'secret', parent: screen.getByRole('dialog') });
    expect(onCopied).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Copied' })).toHaveFocus();
  });
});
