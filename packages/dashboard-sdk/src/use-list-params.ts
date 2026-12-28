import { useCallback, useMemo } from 'react';

import { setOrDelete, useUrlParams } from './url-params';

/** Page index (0-based) and size, the shape `DataList` and `DataTable` use. */
export interface ListPagination {
  pageIndex: number;
  pageSize: number;
}

export interface ListParamsOptions<F extends string> {
  /** Names of the filters, each kept in the search param of the same name. */
  filters?: readonly F[];
  /** Id of the sort option used when the URL names none. Defaults to `''`, the list's first. */
  defaultSort?: string;
  /**
   * Rows per page when the URL names none: the first of the list's page sizes. Defaults to 25,
   * what a `DataList` list starts with; a `layout="grid"` one starts with 12.
   */
  defaultPageSize?: number;
  /**
   * Names of the params, for a page that hosts two lists or already uses one of these names.
   * Defaults: `q`, `sort`, `page` (1-based in the URL) and `size`.
   */
  params?: Partial<Record<'search' | 'sort' | 'page' | 'size', string>>;
}

/** One filter, ready to spread into `FilterChips`: `null` is "All". */
export interface ListFilterParam {
  readonly value: string | null;
  readonly onValueChange: (value: string | null) => void;
}

/** Ready to spread into `DataList` (or `DataTable`, minus the sort props). */
export interface ListDataProps {
  readonly globalFilter: string;
  readonly onGlobalFilterChange: (value: string) => void;
  readonly sort: string;
  readonly onSortChange: (value: string) => void;
  readonly pagination: ListPagination;
  readonly onPaginationChange: (value: ListPagination) => void;
  readonly filtered: boolean;
  readonly onClearFilters: () => void;
}

export interface ListParams<F extends string> {
  /** The search text, also in `dataList.globalFilter`. */
  readonly search: string;
  readonly setSearch: (value: string) => void;
  readonly filters: { readonly [K in F]: ListFilterParam };
  /** Whether a filter or the search is set. The list then says "No results" when it is empty. */
  readonly filtered: boolean;
  /** Clears the filters and the search together and goes back to the first page. */
  readonly clearFilters: () => void;
  readonly dataList: ListDataProps;
}

const NO_FILTERS: readonly never[] = [];

function positiveInt(value: string | null, fallback: number): number {
  const parsed = value === null ? NaN : Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * The state of a collection page, each part in its own URL search param so a reload, a shared
 * link and the back button keep it: search text, named filters, sort and page. A part at its
 * default is removed from the URL, and every change replaces the history entry instead of adding
 * one. Changing the search, a filter or the sort goes back to the first page: the rows on a later
 * one would be others, or none.
 *
 * ```tsx
 * const list = useListParams({ filters: ['status'], defaultSort: 'name' });
 * <FilterChips label="Status" options={STATUS_OPTIONS} {...list.filters.status} />
 * <DataList {...list.dataList} data={rows.filter(byStatus(list.filters.status.value))} ... />
 * ```
 */
export function useListParams<const F extends string = never>(
  options: ListParamsOptions<F> = {},
): ListParams<F> {
  const { filters = NO_FILTERS, defaultSort = '', defaultPageSize = 25, params = {} } = options;
  const searchKey = params.search ?? 'q';
  const sortKey = params.sort ?? 'sort';
  const pageKey = params.page ?? 'page';
  const sizeKey = params.size ?? 'size';

  const { params: current, update } = useUrlParams();

  const setSearch = useCallback(
    (value: string) =>
      update((next) => {
        setOrDelete(next, searchKey, value, '');
        next.delete(pageKey);
      }),
    [update, searchKey, pageKey],
  );

  // The names usually come as an inline array; joined, they make a stable memo key.
  const filterNames = filters.join('&');
  const filterParams = useMemo(() => {
    const result: Record<string, ListFilterParam> = {};
    for (const name of filterNames ? filterNames.split('&') : []) {
      result[name] = {
        value: current.get(name),
        onValueChange: (value) =>
          update((next) => {
            if (value === null) next.delete(name);
            else next.set(name, value);
            next.delete(pageKey);
          }),
      };
    }
    return result as { readonly [K in F]: ListFilterParam };
  }, [filterNames, current, update, pageKey]);

  const search = current.get(searchKey) ?? '';
  const filtered =
    search !== '' ||
    (filterNames !== '' && filterNames.split('&').some((name) => current.has(name)));
  const clearFilters = useCallback(
    () =>
      update((next) => {
        for (const name of filterNames ? filterNames.split('&') : []) next.delete(name);
        next.delete(searchKey);
        next.delete(pageKey);
      }),
    [update, filterNames, searchKey, pageKey],
  );
  const sort = current.get(sortKey) ?? defaultSort;
  const pageIndex = positiveInt(current.get(pageKey), 1) - 1;
  const pageSize = positiveInt(current.get(sizeKey), defaultPageSize);

  const dataList = useMemo<ListDataProps>(
    () => ({
      globalFilter: search,
      onGlobalFilterChange: setSearch,
      sort,
      onSortChange: (value) =>
        update((next) => {
          setOrDelete(next, sortKey, value, defaultSort);
          next.delete(pageKey);
        }),
      pagination: { pageIndex, pageSize },
      onPaginationChange: (value) =>
        update((next) => {
          setOrDelete(next, pageKey, String(value.pageIndex + 1), '1');
          setOrDelete(next, sizeKey, String(value.pageSize), String(defaultPageSize));
        }),
      filtered,
      onClearFilters: clearFilters,
    }),
    [
      search,
      setSearch,
      sort,
      update,
      sortKey,
      defaultSort,
      pageIndex,
      pageSize,
      pageKey,
      sizeKey,
      defaultPageSize,
      filtered,
      clearFilters,
    ],
  );

  return { search, setSearch, filters: filterParams, filtered, clearFilters, dataList };
}
