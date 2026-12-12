import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';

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
}

export interface ListParams<F extends string> {
  /** The search text, also in `dataList.globalFilter`. */
  readonly search: string;
  readonly setSearch: (value: string) => void;
  readonly filters: { readonly [K in F]: ListFilterParam };
  readonly dataList: ListDataProps;
}

const NO_FILTERS: readonly never[] = [];

function setOrDelete(params: URLSearchParams, key: string, value: string, fallback: string) {
  if (value === fallback) params.delete(key);
  else params.set(key, value);
}

function positiveInt(value: string | null, fallback: number): number {
  const parsed = value === null ? NaN : Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * The state of a collection page, each part in its own URL search param so a reload, a shared
 * link and the back button keep it: search text, named filters, sort and page. A part at its
 * default is removed from the URL, and every change replaces the history entry instead of adding
 * one. Changing the search or a filter goes back to the first page, so the results never shrink
 * under a page that no longer exists.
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

  const location = useLocation();
  const navigate = useNavigate();
  const current = useMemo(() => new URLSearchParams(location.search), [location.search]);

  // react-router reads the params of the last render when it applies a functional update, so two
  // writes in one event (DataList sets the search and then the page) would drop the first. Writes
  // build on the params this hook last sent until the router renders the URL they produced.
  const latest = useRef({ location, navigate });
  const pending = useRef<{ from: string; params: URLSearchParams } | null>(null);
  useLayoutEffect(() => {
    latest.current = { location, navigate };
  });

  const update = useCallback((change: (params: URLSearchParams) => void) => {
    const {
      location: { search, hash },
      navigate: go,
    } = latest.current;
    const base =
      pending.current?.from === search ? pending.current.params : new URLSearchParams(search);
    const next = new URLSearchParams(base);
    change(next);
    pending.current = { from: search, params: next };
    const query = next.toString();
    void go({ search: query ? `?${query}` : '', hash }, { replace: true });
  }, []);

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
  const sort = current.get(sortKey) ?? defaultSort;
  const pageIndex = positiveInt(current.get(pageKey), 1) - 1;
  const pageSize = positiveInt(current.get(sizeKey), defaultPageSize);

  const dataList = useMemo<ListDataProps>(
    () => ({
      globalFilter: search,
      onGlobalFilterChange: setSearch,
      sort,
      onSortChange: (value) => update((next) => setOrDelete(next, sortKey, value, defaultSort)),
      pagination: { pageIndex, pageSize },
      onPaginationChange: (value) =>
        update((next) => {
          setOrDelete(next, pageKey, String(value.pageIndex + 1), '1');
          setOrDelete(next, sizeKey, String(value.pageSize), String(defaultPageSize));
        }),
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
    ],
  );

  return { search, setSearch, filters: filterParams, dataList };
}
