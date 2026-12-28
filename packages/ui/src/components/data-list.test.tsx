import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { DataList, type DataListSortOption } from './data-list';

interface Fruit {
  id: string;
  name: string;
  weight: number;
}

const fruits: Fruit[] = [
  { id: '1', name: 'pear', weight: 180 },
  { id: '2', name: 'apple', weight: 150 },
  { id: '3', name: 'melon', weight: 900 },
];

const searchValue = (fruit: Fruit) => fruit.name;
const sortOptions: readonly DataListSortOption<Fruit>[] = [
  { value: 'name', label: 'Name', sortValue: (fruit) => fruit.name },
  { value: 'heaviest', label: 'Heaviest first', sortValue: (fruit) => fruit.weight, desc: true },
];

type ListProps = Partial<React.ComponentProps<typeof DataList<Fruit>>>;

const fruitList = (props: ListProps = {}) => (
  <DataList
    label="Fruits"
    noun="fruit"
    data={fruits}
    getRowId={(fruit) => fruit.id}
    renderItem={(fruit) => <span>{fruit.name}</span>}
    searchValue={searchValue}
    {...props}
  />
);
const renderList = (props?: ListProps) => render(fruitList(props));

const names = () =>
  within(screen.getByRole('list', { name: 'Fruits' }))
    .getAllByRole('listitem')
    .map((item) => item.textContent);

describe('<DataList>', () => {
  it('keeps the order of the data without sort options, and offers no picker', () => {
    renderList();
    expect(names()).toEqual(['pear', 'apple', 'melon']);
    expect(screen.queryByRole('combobox', { name: 'Sort Fruits' })).not.toBeInTheDocument();
  });

  it('sorts by the first option and switches through the picker', async () => {
    const user = userEvent.setup();
    renderList({ sortOptions });
    expect(names()).toEqual(['apple', 'melon', 'pear']);

    await user.click(screen.getByRole('combobox', { name: 'Sort Fruits' }));
    await user.click(await screen.findByRole('option', { name: 'Heaviest first' }));

    expect(names()).toEqual(['melon', 'pear', 'apple']);
  });

  it('searches only in searchValue and reports the count', async () => {
    const user = userEvent.setup();
    renderList({ sortOptions });

    await user.type(screen.getByRole('searchbox', { name: 'Search Fruits' }), 'me');

    expect(names()).toEqual(['melon']);
    expect(screen.getByText('1 of 3 fruits')).toBeVisible();
  });

  it('tells an empty list from a search without results', async () => {
    const user = userEvent.setup();
    renderList({ emptyState: <p>No fruit yet</p> });

    await user.type(screen.getByRole('searchbox', { name: 'Search Fruits' }), 'kiwi');
    expect(screen.getByText('No results')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(names()).toHaveLength(3);
  });

  it('shows the empty state without data', () => {
    renderList({ data: [], emptyState: <p>No fruit yet</p> });
    expect(screen.getByText('No fruit yet')).toBeVisible();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('shows skeletons while loading', () => {
    renderList({ data: undefined, loading: true, loadingItems: 2 });
    expect(screen.getAllByTestId('data-list-skeleton')).toHaveLength(2);
    expect(screen.queryByRole('list', { name: 'Fruits' })).not.toBeInTheDocument();
  });

  it('pages through the items', async () => {
    const user = userEvent.setup();
    renderList({ pageSizeOptions: [2, 4] });
    expect(names()).toEqual(['pear', 'apple']);

    await user.click(screen.getByRole('button', { name: 'Next' }));

    expect(names()).toEqual(['melon']);
    expect(screen.getByText('Page 2 of 2')).toBeVisible();
  });

  describe('keeps the page', () => {
    const many = Array.from({ length: 5 }, (_, index) => ({
      id: String(index),
      name: `fruit ${index}`,
      weight: index,
    }));

    // TanStack resets the page in a microtask after the render that caused it.
    const settle = () => act(async () => {});

    function List({
      rows,
      controlled = false,
      pageIndex = 0,
      ...props
    }: Partial<React.ComponentProps<typeof DataList<Fruit>>> & {
      rows: readonly Fruit[] | undefined;
      controlled?: boolean;
      pageIndex?: number;
    }) {
      const [pagination, setPagination] = useState({ pageIndex, pageSize: 2 });
      return (
        <DataList
          label="Fruits"
          // A new array on every render, as from an inline filter.
          data={rows?.filter(() => true)}
          getRowId={(fruit) => fruit.id}
          renderItem={(fruit) => <span>{fruit.name}</span>}
          searchValue={searchValue}
          pageSizeOptions={[2, 4]}
          {...(controlled ? { pagination, onPaginationChange: setPagination } : {})}
          {...props}
        />
      );
    }
    const next = () => userEvent.click(screen.getByRole('button', { name: 'Next' }));

    it('across a refetch, and goes back to the last page when the current one is gone', async () => {
      const { rerender } = render(<List rows={many} />);
      await next();
      await next();
      rerender(<List rows={many.map((fruit) => ({ ...fruit }))} />);
      await settle();
      expect(screen.getByText('Page 3 of 3')).toBeVisible();
      rerender(<List rows={many.slice(0, 4)} />);
      await settle();
      expect(screen.getByText('Page 2 of 2')).toBeVisible();
      expect(names()).toEqual(['fruit 2', 'fruit 3']);
    });

    it('when the data is filtered inline', async () => {
      render(<List controlled rows={many} />);
      await next();
      await settle();
      expect(screen.getByText('Page 2 of 3')).toBeVisible();
    });

    it('of a link while the data loads', async () => {
      const { rerender } = render(<List controlled pageIndex={1} rows={undefined} loading />);
      rerender(<List controlled pageIndex={1} rows={many} />);
      await settle();
      expect(screen.getByText('Page 2 of 3')).toBeVisible();
    });

    it('but starts over with another sort', async () => {
      render(<List rows={many} sortOptions={sortOptions} />);
      await next();
      await userEvent.click(screen.getByRole('combobox', { name: 'Sort Fruits' }));
      await userEvent.click(await screen.findByRole('option', { name: 'Heaviest first' }));
      expect(screen.getByText('Page 1 of 3')).toBeVisible();
    });
  });

  describe('with filters of its own', () => {
    it('says that nothing matches, and offers to clear them', async () => {
      const onClearFilters = vi.fn();
      const onGlobalFilterChange = vi.fn();
      renderList({
        data: [],
        filtered: true,
        onClearFilters,
        globalFilter: 'kiwi',
        onGlobalFilterChange,
        emptyState: <p>No fruit yet</p>,
      });
      expect(screen.getByText('No results')).toBeVisible();
      expect(screen.queryByText('No fruit yet')).not.toBeInTheDocument();
      // The search may be the reason, so its box stays.
      expect(screen.getByRole('searchbox')).toHaveValue('kiwi');

      await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
      expect(onClearFilters).toHaveBeenCalledOnce();
      expect(onGlobalFilterChange).toHaveBeenLastCalledWith('');
    });

    it('only clears the search when that is what hides the filtered items', async () => {
      const onClearFilters = vi.fn();
      renderList({ filtered: true, onClearFilters });
      await userEvent.type(screen.getByRole('searchbox'), 'kiwi');
      await userEvent.click(screen.getByRole('button', { name: 'Clear search' }));
      expect(names()).toHaveLength(3);
      expect(onClearFilters).not.toHaveBeenCalled();
    });

    it('has no button without a way to clear them', () => {
      renderList({ data: [], filtered: true });
      expect(screen.getByText('No results')).toBeVisible();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });
  });

  describe('with more to load', () => {
    const more = (props = {}) => ({ hasMore: true, pending: false, onLoadMore: vi.fn(), ...props });

    it('shows every loaded item, whatever page the state names, and no pager', () => {
      renderList({
        more: more(),
        pageSizeOptions: [2],
        pagination: { pageIndex: 4, pageSize: 2 },
        onPaginationChange: () => {},
      });
      expect(names()).toHaveLength(3);
      expect(screen.getByText('3 fruits loaded')).toBeVisible();
      expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
    });

    it('says when the search only saw the loaded items', async () => {
      const load = more();
      renderList({ more: load });
      await userEvent.type(screen.getByRole('searchbox'), 'me');
      expect(screen.getByText('1 of 3 loaded fruits')).toBeVisible();
      await userEvent.type(screen.getByRole('searchbox'), 'xx');
      expect(screen.getByText(/^Nothing loaded so far matches/)).toBeVisible();
      await userEvent.click(screen.getByRole('button', { name: 'Load more' }));
      expect(load.onLoadMore).toHaveBeenCalledOnce();
    });

    it('is busy while a batch loads, and hands the focus on after the last one', async () => {
      const props = {
        label: 'Fruits',
        noun: 'fruit',
        getRowId: (fruit: Fruit) => fruit.id,
        renderItem: (fruit: Fruit) => fruit.name,
      };
      const { rerender } = render(
        <DataList {...props} data={fruits.slice(0, 2)} more={more({ label: 'Load older' })} />,
      );
      await userEvent.click(screen.getByRole('button', { name: 'Load older' }));
      rerender(
        <DataList
          {...props}
          data={fruits.slice(0, 2)}
          more={more({ label: 'Load older', pending: true })}
        />,
      );
      expect(screen.getByRole('button', { name: 'Load older' })).toBeDisabled();
      rerender(<DataList {...props} data={fruits} more={more({ hasMore: false })} />);
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
      expect(screen.getByText('3 fruits')).toHaveFocus();
    });

    it('gives the focus back to the button when there is still more', async () => {
      const load = more();
      const { rerender } = renderList({ more: load });
      const button = screen.getByRole('button', { name: 'Load more' });
      await userEvent.click(button);
      rerender(fruitList({ more: { ...load, pending: true } }));
      // What a browser does with a focused button that is disabled, and jsdom does not.
      button.blur();
      rerender(fruitList({ more: load }));
      expect(button).toHaveFocus();
    });

    it('does not claim that nothing matches the filters while there is more', () => {
      renderList({ data: [], filtered: true, onClearFilters: vi.fn(), more: more() });
      expect(screen.getByText(/^Nothing loaded so far matches these filters/)).toBeVisible();
      expect(screen.getByRole('button', { name: 'Clear filters' })).toBeVisible();
      expect(screen.getByRole('button', { name: 'Load more' })).toBeVisible();
    });
  });

  it('does not submit a surrounding form when paging or searching', async () => {
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <DataList
          label="Fruits"
          data={fruits}
          getRowId={(fruit) => fruit.id}
          renderItem={(fruit) => <span>{fruit.name}</span>}
          searchValue={searchValue}
          pageSizeOptions={[2, 4]}
        />
      </form>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search Fruits' }), 'e{Enter}');
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
