import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { CheckboxGroup } from './checkbox-group';

it('keeps a value that has no option when another one is ticked', async () => {
  const onValueChange = vi.fn();
  render(
    <CheckboxGroup
      legend="Roles"
      options={[
        { value: 'a', label: 'A', description: 'Reads.' },
        { value: 'b', label: 'B', disabled: true },
      ]}
      value={['legacy', 'b']}
      onValueChange={onValueChange}
    />,
  );
  expect(screen.getByRole('group', { name: 'Roles' })).toBeInTheDocument();
  expect(screen.getByRole('checkbox', { name: 'B' })).toBeDisabled();
  const first = screen.getByRole('checkbox', { name: 'A' });
  expect(first).toHaveAccessibleDescription('Reads.');
  await userEvent.click(first);
  expect(onValueChange).toHaveBeenCalledWith(['a', 'b', 'legacy']);
});
