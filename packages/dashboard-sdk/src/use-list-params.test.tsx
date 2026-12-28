import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation, useNavigationType } from 'react-router';
import { describe, expect, it } from 'vitest';

import { useListParams, type ListParamsOptions } from './use-list-params';

const at = (entry: string) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <MemoryRouter initialEntries={[entry]}>{children}</MemoryRouter>;
  };

function renderList<F extends string>(entry: string, options?: ListParamsOptions<F>) {
  return renderHook(
    () => ({
      list: useListParams<F>(options),
      location: useLocation(),
      navigationType: useNavigationType(),
    }),
    { wrapper: at(entry) },
  );
}

describe('useListParams', () => {
  it('starts from the defaults on a clean URL', () => {
    const { result } = renderList('/x', { filters: ['status'], defaultSort: 'name' });
    expect(result.current.list.search).toBe('');
    expect(result.current.list.filters.status.value).toBeNull();
    expect(result.current.list.dataList).toMatchObject({
      globalFilter: '',
      sort: 'name',
      pagination: { pageIndex: 0, pageSize: 25 },
    });
  });

  it('reads every part from its own param, the page 1-based', () => {
    const { result } = renderList('/x?q=web&status=failed&sort=newest&page=3&size=50', {
      filters: ['status'],
      defaultSort: 'name',
    });
    expect(result.current.list.filters.status.value).toBe('failed');
    expect(result.current.list.dataList).toMatchObject({
      globalFilter: 'web',
      sort: 'newest',
      pagination: { pageIndex: 2, pageSize: 50 },
    });
  });

  it('ignores a page or size that is not a positive whole number', () => {
    const { result } = renderList('/x?page=-1&size=abc');
    expect(result.current.list.dataList.pagination).toEqual({ pageIndex: 0, pageSize: 25 });
  });

  it('removes a part from the URL when it returns to its default', () => {
    const { result } = renderList('/x?page=2&sort=newest', { defaultSort: 'name' });
    act(() => result.current.list.dataList.onPaginationChange({ pageIndex: 0, pageSize: 25 }));
    expect(result.current.location.search).toBe('?sort=newest');
    act(() => result.current.list.dataList.onSortChange('name'));
    expect(result.current.location.search).toBe('');
  });

  it('goes back to the first page when the search, a filter or the sort changes', () => {
    const { result } = renderList('/x?page=4', { filters: ['status'] });
    act(() => result.current.list.dataList.onSortChange('newest'));
    expect(result.current.location.search).toBe('?sort=newest');
    act(() => result.current.list.dataList.onSortChange(''));

    act(() => result.current.list.filters.status.onValueChange('failed'));
    expect(result.current.location.search).toBe('?status=failed');

    act(() => result.current.list.dataList.onPaginationChange({ pageIndex: 2, pageSize: 25 }));
    act(() => result.current.list.setSearch('web'));
    expect(result.current.location.search).toBe('?status=failed&q=web');

    act(() => result.current.list.filters.status.onValueChange(null));
    expect(result.current.location.search).toBe('?q=web');
  });

  it('keeps both of two writes in one event, as DataList sends search and page together', () => {
    const { result } = renderList('/x?page=2');
    act(() => {
      result.current.list.dataList.onGlobalFilterChange('web');
      result.current.list.dataList.onPaginationChange({ pageIndex: 0, pageSize: 50 });
    });
    expect(result.current.location.search).toBe('?q=web&size=50');
  });

  it('replaces the history entry and keeps the hash', () => {
    const { result } = renderList('/x#top');
    act(() => result.current.list.setSearch('web'));
    expect(result.current.location).toMatchObject({ search: '?q=web', hash: '#top' });
    expect(result.current.navigationType).toBe('REPLACE');
  });

  it('takes other param names', () => {
    const { result } = renderList('/x?find=a&p=2', { params: { search: 'find', page: 'p' } });
    expect(result.current.list.search).toBe('a');
    expect(result.current.list.dataList.pagination.pageIndex).toBe(1);
  });

  it('knows whether something narrows the list, and clears it in one go', () => {
    const { result } = renderList('/x?status=failed&q=web&page=2&sort=newest&tab=a', {
      filters: ['status', 'pool'],
    });
    expect(result.current.list.filtered).toBe(true);
    expect(result.current.list.dataList.filtered).toBe(true);
    act(() => result.current.list.dataList.onClearFilters());
    expect(result.current.location.search).toBe('?sort=newest&tab=a');
    expect(result.current.list.filtered).toBe(false);

    act(() => result.current.list.setSearch('web'));
    expect(result.current.list.filtered).toBe(true);
    act(() => result.current.list.clearFilters());
    expect(result.current.list.search).toBe('');
  });

  it('keeps its handlers stable while the URL changes', () => {
    const { result } = renderList('/x', { filters: ['status'] });
    const { onGlobalFilterChange } = result.current.list.dataList;
    act(() => result.current.list.setSearch('web'));
    expect(result.current.list.dataList.onGlobalFilterChange).toBe(onGlobalFilterChange);
  });
});
