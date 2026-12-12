import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { OneTimeSecret, SecretInput, StoredSecretInput, type SecretChange } from './secret-input';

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
    expect(screen.queryByLabelText('API key')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Replace' }));
    await userEvent.type(screen.getByLabelText('API key'), 'new');
    expect(onChange).toHaveBeenLastCalledWith({ action: 'replace', value: 'new' });

    await userEvent.click(screen.getByRole('button', { name: 'Keep current' }));
    expect(onChange).toHaveBeenLastCalledWith({ action: 'keep' });

    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onChange).toHaveBeenLastCalledWith({ action: 'clear' });
    expect(screen.getByText('Will be removed when you save')).toBeInTheDocument();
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
});
