import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Dialog, DialogContent, DialogDescription, DialogTitle, type Option } from '../index';
import { Combobox, type ComboboxOption, type ComboboxProps } from './combobox';

const USERS: Option[] = [
  { value: 'u1', label: 'Alice Archer', description: 'Edge team' },
  { value: 'u2', label: 'Bob Baker' },
  { value: 'u3', label: 'Carol Cook', disabled: true },
  { value: 'u4', label: 'Dave Archer' },
];

type StaticProps = Partial<Extract<ComboboxProps, { options: readonly Option[] }>>;

function Picker({ value: initial = null, onValueChange, ...props }: StaticProps) {
  const [value, setValue] = useState(initial);
  return (
    <Combobox
      label="User"
      options={USERS}
      {...props}
      value={value}
      onValueChange={(next) => {
        setValue(next);
        onValueChange?.(next);
      }}
    />
  );
}

const trigger = () => screen.getByRole('combobox', { name: 'User' });
const search = () => screen.findByRole('combobox', { name: 'Search User' });
/** The option a screen reader is told about while the focus stays in the search box. */
const activeOption = (input: HTMLElement) =>
  document.getElementById(input.getAttribute('aria-activedescendant') ?? '');

describe('Combobox', () => {
  it('opens a searchable list, picks with the keyboard and gives the focus back', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Picker placeholder="Select a user" onValueChange={onValueChange} />);
    expect(trigger()).toHaveTextContent('Select a user');
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');

    await user.tab();
    await user.keyboard('{ArrowDown}');
    const input = await search();
    expect(input).toHaveFocus();
    const list = screen.getByRole('listbox', { name: 'User' });
    expect(within(list).getAllByRole('option')).toHaveLength(4);
    expect(activeOption(input)).toHaveTextContent('Alice Archer');

    await user.type(input, 'ARCH');
    expect(
      within(list)
        .getAllByRole('option')
        .map((row) => row.textContent),
    ).toEqual(['Alice ArcherEdge team', 'Dave Archer']);
    expect(screen.getByRole('status')).toHaveTextContent('2 options');
    await user.keyboard('{ArrowDown}');
    expect(activeOption(input)).toHaveTextContent('Dave Archer');
    await user.keyboard('{Enter}');

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('u4');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(trigger()).toHaveTextContent('Dave Archer');
    expect(trigger()).toHaveFocus();
  });

  it('starts at the chosen option, marks it and skips disabled ones', async () => {
    const user = userEvent.setup();
    render(<Picker value="u2" />);
    await user.click(trigger());
    const input = await search();
    expect(activeOption(input)).toHaveTextContent('Bob Baker');
    expect(screen.getByRole('option', { name: 'Bob Baker' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('option', { name: /Alice/ })).toHaveAttribute('aria-checked', 'false');
    await user.keyboard('{ArrowDown}');
    expect(activeOption(input)).toHaveTextContent('Dave Archer');
  });

  it('keeps and shows a value that has no option', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { unmount } = render(<Picker value="gone" onValueChange={onValueChange} />);
    expect(trigger()).toHaveTextContent('gone');
    await user.click(trigger());
    await search();
    await user.keyboard('{Escape}');
    expect(trigger()).toHaveTextContent('gone');
    expect(onValueChange).not.toHaveBeenCalled();
    unmount();

    render(<Picker value="gone" valueLabel="Erin (removed)" />);
    expect(trigger()).toHaveTextContent('Erin (removed)');
  });

  it('takes an option with an empty value as "none"', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Picker
        value="u1"
        options={[{ value: '', label: 'Nobody' }, ...USERS]}
        onValueChange={onValueChange}
      />,
    );
    await user.click(trigger());
    await user.click(await screen.findByRole('option', { name: 'Nobody' }));
    expect(onValueChange).toHaveBeenCalledWith('');
    expect(trigger()).toHaveTextContent('Nobody');
  });

  it('draws options with renderOption and says when nothing matches', async () => {
    const user = userEvent.setup();
    render(<Picker emptyText="No such user" renderOption={(option) => <b>{option.value}</b>} />);
    await user.click(trigger());
    expect(await screen.findByRole('option', { name: 'u1' })).toBeVisible();
    await user.keyboard('zzz');
    expect(screen.getByRole('status')).toHaveTextContent('No such user');
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('listbox', { hidden: true })).toBeInTheDocument();
  });

  it('draws only the first of very many options', async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 5000 }, (_, index) => ({
      value: `v${index}`,
      label: `Service ${index}`,
    }));
    render(<Picker options={many} />);
    await user.click(trigger());
    expect(await screen.findAllByRole('option')).toHaveLength(100);
    expect(screen.getByRole('status')).toHaveTextContent('The first 100 of 5000');
    await user.keyboard('4999');
    expect(screen.getByRole('option')).toHaveTextContent('Service 4999');
  });

  it('works in a dialog: the list scrolls and Escape closes only the list', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogTitle>Add member</DialogTitle>
          <DialogDescription>Pick a user.</DialogDescription>
          <Picker />
        </DialogContent>
      </Dialog>,
    );
    await user.click(trigger());
    await search();
    // The dialog blocks the wheel outside of itself, and the list sits in the body.
    const list = screen.getByRole('listbox');
    Object.defineProperties(list, {
      scrollHeight: { value: 900 },
      clientHeight: { value: 200 },
    });
    list.style.overflowY = 'auto';
    const wheel = new WheelEvent('wheel', { deltaY: 40, bubbles: true, cancelable: true });
    fireEvent(list, wheel);
    expect(wheel.defaultPrevented).toBe(false);

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(trigger()).toHaveFocus();
  });

  it('reports a blur only when the focus leaves the whole control', async () => {
    const user = userEvent.setup();
    const onBlur = vi.fn();
    render(<Picker onBlur={onBlur} />);
    await user.click(trigger());
    await search();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(trigger()).toHaveFocus());
    expect(onBlur).not.toHaveBeenCalled();
    await user.tab();
    expect(onBlur).toHaveBeenCalledOnce();
  });
});

describe('Combobox with groups and keywords', () => {
  const REPOS: ComboboxOption[] = [
    { value: 'empty', label: 'A new repository', keywords: ['blank'] },
    { value: 'https://git.test/edge/robot', label: 'robot', group: 'Edge' },
    { value: 'https://git.test/cloud/site', label: 'site', group: 'Cloud' },
    { value: 'https://git.test/edge/arm', label: 'arm', group: 'Edge' },
  ];
  const rows = () => screen.queryAllByRole('option').map((row) => row.textContent);

  it('lists options under their group and walks them in that order', async () => {
    const user = userEvent.setup();
    render(<Picker options={REPOS} />);
    await user.click(trigger());
    const input = await search();
    expect(rows()).toEqual(['A new repository', 'robot', 'arm', 'site']);
    const edge = screen.getByRole('group', { name: 'Edge' });
    expect(within(edge).getAllByRole('option')).toHaveLength(2);
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(activeOption(input)).toHaveTextContent('arm');
    await user.keyboard('{ArrowDown}');
    expect(activeOption(input)).toHaveTextContent('site');

    await user.type(input, 'site');
    expect(screen.queryByRole('group', { name: 'Edge' })).not.toBeInTheDocument();
  });

  it('finds by keyword and by value, but not by the middle of an id', async () => {
    const user = userEvent.setup();
    render(<Picker options={[...REPOS, { value: '64be12', label: 'Zoe' }]} />);
    await user.click(trigger());
    const input = await search();
    await user.type(input, 'blank');
    expect(rows()).toEqual(['A new repository']);
    await user.clear(input);
    await user.type(input, 'https://git.test/edge/robot');
    expect(rows()).toEqual(['robot']);
    await user.clear(input);
    await user.type(input, 'be');
    expect(rows()).toEqual([]);
    await user.clear(input);
    await user.type(input, '64be');
    expect(rows()).toEqual(['Zoe']);
  });
});

describe('Combobox with allowCustom', () => {
  it('offers the typed text after the matches and takes it with Enter', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Picker allowCustom onValueChange={onValueChange} />);
    await user.click(trigger());
    await search();
    expect(screen.queryByRole('option', { name: /^Use/ })).not.toBeInTheDocument();
    await user.keyboard('bob');
    expect(screen.getAllByRole('option').map((row) => row.textContent)).toEqual([
      'Bob Baker',
      'Use bob',
    ]);
    await user.keyboard('by');
    expect(screen.getByRole('status')).not.toHaveTextContent('No matches');
    await user.keyboard('{Enter}');
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('bobby');
    expect(trigger()).toHaveTextContent('bobby');
  });

  it('does not offer the text of an option', async () => {
    const user = userEvent.setup();
    render(<Picker allowCustom />);
    await user.click(trigger());
    await search();
    await user.keyboard('Bob Baker');
    expect(screen.getAllByRole('option')).toHaveLength(1);
  });

  it('says why a text is refused', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Picker
        onValueChange={onValueChange}
        allowCustom={(text) => (/\s/.test(text) ? 'No spaces.' : undefined)}
      />,
    );
    await user.click(trigger());
    await search();
    await user.keyboard('x y{Enter}');
    expect(screen.getByRole('status')).toHaveTextContent('No spaces.');
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
    expect(onValueChange).not.toHaveBeenCalled();
    await user.keyboard('{Backspace}{Backspace}{Enter}');
    expect(onValueChange).toHaveBeenCalledWith('x');
  });
});

describe('Combobox with loadOptions', () => {
  function RemotePicker({
    loadOptions,
  }: {
    loadOptions: NonNullable<ComboboxProps['loadOptions']>;
  }) {
    const [value, setValue] = useState<string | null>(null);
    return (
      <Combobox
        label="User"
        // A new function on every render, as callers write it.
        loadOptions={(query, signal) => loadOptions(query, signal)}
        value={value}
        onValueChange={setValue}
      />
    );
  }

  it('searches once per pause, aborts the search before and remembers what was picked', async () => {
    const user = userEvent.setup();
    const signals: AbortSignal[] = [];
    const loadOptions = vi.fn((query: string, signal: AbortSignal) => {
      signals.push(signal);
      return Promise.resolve(USERS.filter((option) => option.label.includes(query)));
    });
    render(<RemotePicker loadOptions={loadOptions} />);
    expect(loadOptions).not.toHaveBeenCalled();
    await user.click(trigger());
    expect(await screen.findAllByRole('option')).toHaveLength(4);
    await user.type(await search(), 'Bob');
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1));
    expect(loadOptions.mock.calls.map(([query]) => query)).toEqual(['', 'Bob']);
    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(false);

    await user.keyboard('{Enter}');
    expect(trigger()).toHaveTextContent('Bob Baker');
  });

  it('does not let Enter pick a result of the search before', async () => {
    const user = userEvent.setup();
    let answer: (options: Option[]) => void = () => undefined;
    render(
      <RemotePicker
        loadOptions={(query) =>
          query === '' ? Promise.resolve(USERS) : new Promise((resolve) => (answer = resolve))
        }
      />,
    );
    await user.click(trigger());
    await screen.findAllByRole('option');
    await user.keyboard('dave{Enter}');
    // Still open, so nothing was picked.
    expect(screen.getByRole('listbox')).toHaveAttribute('aria-busy', 'true');

    // The search starts after the pause.
    await new Promise((resolve) => setTimeout(resolve, 300));
    act(() => answer([USERS[3]!, USERS[0]!]));
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(2));
    expect(activeOption(await search())).toHaveTextContent('Dave Archer');
    await user.keyboard('{Enter}');
    expect(trigger()).toHaveTextContent('Dave Archer');
  });

  it('takes a typed text once the search is over, also when it failed', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Combobox
        label="User"
        value={null}
        onValueChange={onValueChange}
        allowCustom
        loadOptions={(query) =>
          query === '' ? Promise.resolve(USERS) : Promise.reject(new Error('Service unavailable'))
        }
      />,
    );
    await user.click(trigger());
    await screen.findAllByRole('option');
    await user.keyboard('erin{Enter}');
    expect(onValueChange).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Service unavailable'),
    );
    expect(screen.getAllByRole('option').map((row) => row.textContent)).toEqual(['Use erin']);
    await user.keyboard('{Enter}');
    expect(onValueChange).toHaveBeenCalledWith('erin');
  });

  it('shows a failed search and tries again from the keyboard', async () => {
    const user = userEvent.setup();
    const loadOptions = vi
      .fn<NonNullable<ComboboxProps['loadOptions']>>()
      .mockRejectedValueOnce(new Error('Service unavailable'))
      .mockResolvedValue(USERS);
    render(<RemotePicker loadOptions={loadOptions} />);
    await user.click(trigger());
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Could not load the optionsService unavailable',
      ),
    );
    await user.tab();
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(await screen.findAllByRole('option')).toHaveLength(4);
  });
});
