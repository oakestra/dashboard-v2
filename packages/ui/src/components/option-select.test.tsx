import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { OptionSelect } from './option-select';

const OPTIONS = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta' },
  { value: 'c', label: 'Gamma', disabled: true },
];

describe('OptionSelect', () => {
  it('shows the selected label and passes trigger attributes through', () => {
    render(
      <OptionSelect
        id="pick"
        label="Letter"
        options={OPTIONS}
        value="b"
        onValueChange={() => {}}
      />,
    );
    const trigger = screen.getByRole('combobox', { name: 'Letter' });
    expect(trigger).toHaveAttribute('id', 'pick');
    expect(trigger).toHaveTextContent('Beta');
  });

  it('shows the placeholder without a value', () => {
    render(
      <OptionSelect
        aria-label="Letter"
        options={OPTIONS}
        value=""
        placeholder="Pick one"
        onValueChange={() => {}}
      />,
    );
    expect(screen.getByRole('combobox')).toHaveTextContent('Pick one');
  });

  it('maps the empty option to an empty string in both directions', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <OptionSelect
        aria-label="Letter"
        options={OPTIONS}
        value="a"
        emptyOption={{ label: 'Any letter' }}
        onValueChange={onValueChange}
      />,
    );
    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByRole('option', { name: 'Any letter' }));
    expect(onValueChange).toHaveBeenCalledWith('');
  });

  it('types the value of an inline handler, with and without an empty option', () => {
    type Letter = 'a' | 'b';
    const letters = [{ value: 'a', label: 'Alpha' }] satisfies { value: Letter; label: string }[];
    const pick = (letter: Letter) => letter;
    render(
      <>
        <OptionSelect<Letter>
          label="One"
          options={letters}
          value="a"
          onValueChange={(value) => pick(value)}
        />
        <OptionSelect
          label="Two"
          options={letters}
          value="a"
          emptyOption={{ label: 'Any letter' }}
          onValueChange={(value) => value === '' || pick(value)}
        />
      </>,
    );
    expect(screen.getAllByRole('combobox')).toHaveLength(2);
  });

  it('describes an option in the list and shows only its label when closed', async () => {
    const user = userEvent.setup();
    render(
      <OptionSelect
        aria-label="Letter"
        options={[{ value: 'a', label: 'Alpha', description: 'The first one' }]}
        value="a"
        onValueChange={() => {}}
      />,
    );
    expect(screen.getByRole('combobox')).toHaveTextContent(/^Alpha$/);
    await user.click(screen.getByRole('combobox'));
    expect(await screen.findByRole('option', { name: 'Alpha' })).toHaveAccessibleDescription(
      'The first one',
    );
  });

  it('displays the empty option for an empty value', () => {
    render(
      <OptionSelect
        aria-label="Letter"
        options={OPTIONS}
        value=""
        emptyOption={{ label: 'Any letter' }}
        onValueChange={() => {}}
      />,
    );
    expect(screen.getByRole('combobox')).toHaveTextContent('Any letter');
  });
});
