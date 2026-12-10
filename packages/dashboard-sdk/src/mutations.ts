import {
  useMutation,
  useQueryClient,
  type QueryKey,
  type UseMutationOptions,
  type UseMutationResult,
} from '@tanstack/react-query';

import { useNotify } from './hooks';

/** What the shell's error policy reads from a query's `meta`. */
export interface OakestraQueryMeta extends Record<string, unknown> {
  /** No toast for this query's errors, e.g. polls whose failure is an expected state. */
  silent?: boolean;
  /** Toast title when a background refetch fails; the error itself becomes the description. */
  errorMessage?: string;
}

/** What the shell's error policy reads from a mutation's `meta`. */
export interface OakestraMutationMeta extends Record<string, unknown> {
  /** No toast; the component shows the error itself (forms that render errors inline). */
  silent?: boolean;
  /** Toast title, e.g. "Could not update the email address". Defaults to a generic one. */
  errorMessage?: string;
}

// Declared here and not in the shell, so `meta: { silent: true }` is checked in addon code too:
// a misspelled key would otherwise be accepted and the toast it was meant to stop would show.
declare module '@tanstack/react-query' {
  interface Register {
    queryMeta: OakestraQueryMeta;
    mutationMeta: OakestraMutationMeta;
  }
}

export interface AddonMutationOptions<TData, TVariables, TContext> extends Omit<
  UseMutationOptions<TData, Error, TVariables, TContext>,
  'meta'
> {
  /**
   * Title of the toast when the mutation fails ("Could not delete the pool"); the error's own
   * message becomes its description. `false` for no toast at all, when the component shows the
   * error itself, as forms do. Required, so that no failure is ever toasted as "The action
   * failed" and none is toasted twice by a second `notify.error` in `onError`.
   */
  errorMessage: string | false;
  /** Toast after success: a text, or a function of the result. Leave it out for none. */
  success?: string | ((data: TData, variables: TVariables) => string);
  /**
   * Query keys to invalidate after success, each the narrowest prefix covering what changed.
   * The mutation stays pending until those refetches are done, so a dialog that closes on
   * success closes over fresh data.
   */
  invalidate?: readonly QueryKey[] | ((data: TData, variables: TVariables) => readonly QueryKey[]);
}

/**
 * `useMutation` with the dashboard's conventions built in: one error toast from the shell (or
 * none), the caches refreshed, then the success toast.
 *
 * ```ts
 * const remove = useAddonMutation({
 *   mutationFn: (id: string) => client.delete(`/pools/${encodeURIComponent(id)}`),
 *   errorMessage: 'Could not delete the pool',
 *   success: 'Pool deleted',
 *   invalidate: [addonQueryKey(ADDON_ID, 'pools')],
 * });
 * ```
 */
export function useAddonMutation<TData = unknown, TVariables = void, TContext = unknown>(
  options: AddonMutationOptions<TData, TVariables, TContext>,
): UseMutationResult<TData, Error, TVariables, TContext> {
  const { errorMessage, success, invalidate, onSuccess, ...rest } = options;
  const queryClient = useQueryClient();
  const notify = useNotify();
  return useMutation<TData, Error, TVariables, TContext>({
    ...rest,
    meta: errorMessage === false ? { silent: true } : { errorMessage },
    onSuccess: async (data, variables, ...more) => {
      const keys = typeof invalidate === 'function' ? invalidate(data, variables) : invalidate;
      if (keys?.length) {
        await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      }
      if (success)
        notify.success(typeof success === 'function' ? success(data, variables) : success);
      await onSuccess?.(data, variables, ...more);
    },
  });
}
