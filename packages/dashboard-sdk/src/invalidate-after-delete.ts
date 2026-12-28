import { matchQuery, type QueryClient, type QueryKey } from '@tanstack/react-query';

// Lists hold models with an `_id`; details and anything else are left as they are.
function isModelList(data: unknown): data is readonly { _id?: unknown }[] {
  return Array.isArray(data);
}

/**
 * Cache update after deleting the entity with `_id` `id`.
 *
 * - Its own entries (`deleted`) are only marked stale: the page is still mounted until the caller
 *   navigates away, and a refetch would 404. Removing them does not help, mounted observers
 *   fetch a removed query again at once.
 * - It is dropped from every cached list under `refresh` first, otherwise the list the user
 *   returns to shows it until the refetch lands, and its row queries its services, which 404.
 * - Everything else under `refresh` is refetched as usual.
 */
export async function invalidateAfterDelete(
  queryClient: QueryClient,
  {
    id,
    deleted,
    refresh,
  }: { id: string; deleted: readonly QueryKey[]; refresh: readonly QueryKey[] },
): Promise<void> {
  const isDeleted = (query: Parameters<typeof matchQuery>[1]) =>
    deleted.some((queryKey) => matchQuery({ queryKey }, query));
  for (const queryKey of refresh) {
    queryClient.setQueriesData<unknown>(
      { queryKey, predicate: (query) => !isDeleted(query) },
      (data: unknown) => (isModelList(data) ? data.filter((item) => item._id !== id) : data),
    );
  }
  await Promise.all(
    deleted.map((queryKey) => queryClient.invalidateQueries({ queryKey, refetchType: 'none' })),
  );
  await Promise.all(
    refresh.map((queryKey) =>
      queryClient.invalidateQueries({ queryKey, predicate: (query) => !isDeleted(query) }),
    ),
  );
}
