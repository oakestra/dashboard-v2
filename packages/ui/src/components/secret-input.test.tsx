import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { OneTimeSecret, SecretInput, StoredSecretInput, type SecretChange } from './secret-input';
import { SettingRow } from './setting-row';

describe('SecretInput', () => {
  it('is masked, keeps password managers out and can be revealed', async () => {
    render(<SecretInput aria-label="Token" defaultValue="s3cret" />);
    const input = screen.getByLabelText('Token');
    expect(input).toHaveAttribute('type', 'password');
    expect(input).toHaveAttribute('autocomplete', 'new-password');
    expect(input).toHaveAttribute('data-1p-ignore');
    await userEvent.click(screen.getByRole('button', { name: 'Show value' }));
    expect(input).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Hide value' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});

describe('StoredSecretInput', () => {
  function Harness({ onChange }: { onChange: (change: SecretChange) => void }) {
    const [value, setValue] = useState<SecretChange>({ action: 'keep' });
    return (
      <StoredSecretInput
        stored
        clearable
        aria-label="API key"
        value={value}
        onValueChange={(change) => {
          setValue(change);
          onChange(change);
        }}
      />
    );
  }

  it('keeps a stored value until the user replaces or removes it', async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    expect(screen.getByText('Stored')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'API key' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Replace API key' }));
    await userEvent.type(screen.getByLabelText('API key'), 'new');
    expect(onChange).toHaveBeenLastCalledWith({ action: 'replace', value: 'new' });

    await userEvent.click(screen.getByRole('button', { name: 'Keep current API key' }));
    expect(onChange).toHaveBeenLastCalledWith({ action: 'keep' });

    await userEvent.click(screen.getByRole('button', { name: 'Remove API key' }));
    expect(onChange).toHaveBeenLastCalledWith({ action: 'clear' });
    expect(screen.getByText('Will be removed when you save')).toBeInTheDocument();
  });

  it('is named and described by its row and never drops the focus', async () => {
    function Row() {
      const [value, setValue] = useState<SecretChange>({ action: 'keep' });
      return (
        <SettingRow label="Registry token" description="Pulls images." error="Expired.">
          {(control) => (
            <StoredSecretInput
              {...control}
              stored
              clearable
              value={value}
              onValueChange={setValue}
            />
          )}
        </SettingRow>
      );
    }
    render(<Row />);
    const button = (name: string) => screen.getByRole('button', { name: `${name} Registry token` });
    expect(screen.getByRole('group', { name: 'Registry token' })).toHaveAccessibleDescription(
      'Pulls images. Expired.',
    );
    await userEvent.click(button('Remove'));
    expect(button('Keep current')).toHaveFocus();
    await userEvent.click(button('Keep current'));
    expect(button('Replace')).toHaveFocus();
    await userEvent.click(button('Replace'));
    expect(screen.getByLabelText('Registry token', { selector: 'input' })).toHaveFocus();
  });

  it('is a plain secret input when nothing is stored', () => {
    render(
      <StoredSecretInput
        stored={false}
        aria-label="API key"
        value={{ action: 'keep' }}
        onValueChange={() => {}}
      />,
    );
    expect(screen.getByLabelText('API key')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Keep current' })).not.toBeInTheDocument();
  });
});

describe('OneTimeSecret', () => {
  it('shows the value with the standard warning', () => {
    render(<OneTimeSecret label="API key" value="oak_123" />);
    expect(screen.getByText('oak_123')).toBeInTheDocument();
    expect(screen.getByText(/only time it is shown/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy API key' })).toBeInTheDocument();
  });

  it('selects the value where the browser refuses to copy, and notices the manual copy', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    const onSecured = vi.fn();
    render(<OneTimeSecret label="API key" value="oak_123" onSecured={onSecured} />);
    await user.click(screen.getByRole('button', { name: 'Copy API key' }));
    expect(await screen.findByText(/press Ctrl\+C or Cmd\+C/)).toBeInTheDocument();
    expect(window.getSelection()?.toString()).toBe('oak_123');
    expect(onSecured).not.toHaveBeenCalled();
    fireEvent.copy(screen.getByText('oak_123'));
    expect(onSecured).toHaveBeenCalledOnce();
  });

  it('says once the value is on the clipboard', async () => {
    const user = userEvent.setup();
    const onSecured = vi.fn();
    render(<OneTimeSecret label="API key" value="oak_123" onSecured={onSecured} />);
    await user.click(screen.getByRole('button', { name: 'Copy API key' }));
    expect(await screen.findByText('Copied.')).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe('oak_123');
    expect(onSecured).toHaveBeenCalledOnce();
  });
});
