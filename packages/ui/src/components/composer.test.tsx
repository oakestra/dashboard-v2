import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Composer, type ComposerProps } from './composer';

function setup(props: Partial<ComposerProps> = {}) {
  const onSend = vi.fn();
  function Chat() {
    const [value, setValue] = useState(props.value ?? '');
    return (
      <Composer
        {...props}
        value={value}
        onValueChange={setValue}
        onSend={(text) => {
          onSend(text);
          setValue('');
        }}
      />
    );
  }
  render(<Chat />);
  return {
    onSend,
    input: screen.getByRole('textbox', { name: props.label ?? 'Message' }),
    user: userEvent.setup(),
  };
}
const send = () => screen.getByRole('button', { name: 'Send' });

describe('Composer', () => {
  it('sends the trimmed text on Enter and starts a new line on Shift+Enter', async () => {
    const { onSend, input, user } = setup();
    expect(input).toHaveAccessibleName('Message');
    await user.type(input, ' one{Shift>}{Enter}{/Shift}two {Enter}');
    expect(onSend.mock.calls).toEqual([['one\ntwo']]);
    expect(input).toHaveValue('');
  });

  it('sends on Cmd or Ctrl and Enter when Enter is a new line', async () => {
    const { onSend, input, user } = setup({ submitKey: 'mod+enter' });
    await user.type(input, 'one{Enter}two');
    expect(onSend).not.toHaveBeenCalled();
    await user.keyboard('{Control>}{Enter}{/Control}');
    await user.type(input, 'three{Meta>}{Enter}{/Meta}');
    expect(onSend.mock.calls).toEqual([['one\ntwo'], ['three']]);
    expect(input).toHaveAccessibleDescription('Ctrl + Enter to send');
  });

  it.each([{ isComposing: true }, { keyCode: 229 }])(
    'leaves Enter to an input method (%o)',
    (init) => {
      const { onSend, input } = setup({ value: 'にほん' });
      const event = createEvent.keyDown(input, { key: 'Enter', ...init });
      fireEvent(input, event);
      expect(onSend).not.toHaveBeenCalled();
      expect(event.defaultPrevented).toBe(false);
    },
  );

  it('sends nothing without text', async () => {
    const { onSend, input, user } = setup({ value: '  ' });
    expect(send()).toBeDisabled();
    await user.type(input, '{Enter}');
    expect(onSend).not.toHaveBeenCalled();
    expect(input).toHaveValue('  ');
  });

  it('takes canSend from the addon', async () => {
    const { onSend, user } = setup({ canSend: true });
    await user.click(send());
    expect(onSend).toHaveBeenCalledWith('');
  });

  it('returns the focus to the text after a click on Send', async () => {
    const { onSend, input, user } = setup({ value: 'one' });
    await user.click(send());
    expect(onSend).toHaveBeenCalledWith('one');
    expect(input).toHaveFocus();
  });

  it('offers Stop while pending, and lets the next message be typed but not sent', async () => {
    const onStop = vi.fn();
    const { onSend, input, user } = setup({ pending: true, onStop });
    await user.type(input, 'next{Enter}');
    expect(onSend).not.toHaveBeenCalled();
    expect(input).toHaveValue('next');
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    expect(onStop).toHaveBeenCalledOnce();
    expect(input).toHaveFocus();
  });

  it('shows a busy Send button while pending without onStop', () => {
    setup({ value: 'next', pending: true });
    expect(send()).toBeDisabled();
    expect(send()).toHaveAttribute('aria-busy', 'true');
  });

  it('can be disabled, and passes the rest to the text box', async () => {
    const ref = { current: null as HTMLTextAreaElement | null };
    const { onSend, input, user } = setup({
      value: 'one',
      disabled: true,
      label: 'Your answer',
      placeholder: 'Not ready',
      actions: <input aria-label="Model" />,
      ref,
    });
    expect(input).toBeDisabled();
    expect(send()).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Your answer' })).toBe(ref.current);
    expect(screen.getByPlaceholderText('Not ready')).toBe(ref.current);
    await user.type(screen.getByRole('textbox', { name: 'Model' }), 'x{Enter}');
    expect(onSend).not.toHaveBeenCalled();
  });
});
