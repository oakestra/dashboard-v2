import {
  useMutation,
  useQueryClient,
  type QueryKey,
  type UseMutationOptions,
  type UseMutationResult,
} from '@tanstack/react-query';
import { useRef } from 'react';

import { useAddonClient, type AddonClient } from './addon-client';
import { useNotify } from './hooks';
import type { NotifyOptions } from './types';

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
  'meta' | 'mutationFn'
> {
  /**
   * Sends the request. `client` is the one of `useAddonClient()`, so a component that only
   * mutates does not have to call that hook. (TanStack Query passes a context there whose `client`
   * is the `QueryClient`; use `invalidate` for that.)
   */
  mutationFn: (variables: TVariables, client: AddonClient) => Promise<TData>;
  /**
   * Title of the toast when the mutation fails ("Could not delete the pool"); the error's own
   * message becomes its description. `false` for no toast at all, when the component shows the
   * error itself, as forms do. Required, so that no failure is ever toasted as "The action
   * failed" and none is toasted twice by a second `notify.error` in `onError`.
   */
  errorMessage: string | false;
  /**
   * Toast after success: a text, or a function of the result that returns a text or the parts of
   * the toast. Leave it out for none.
   */
  success?:
    | string
    | ((
        data: TData,
        variables: TVariables,
      ) => string | ({ message: string } & Pick<NotifyOptions, 'description' | 'action'>));
  /**
   * Query keys to invalidate after success, each the narrowest prefix covering what changed.
   * The mutation stays pending until those refetches are done, so a dialog that closes on
   * success closes over fresh data.
   */
  invalidate?: readonly QueryKey[] | ((data: TData, variables: TVariables) => readonly QueryKey[]);
  /**
   * For variables or results that are secrets (a password, a one-time token). They are dropped as
   * soon as the mutation has settled instead of staying in the shared mutation cache for minutes.
   * `data`, `error` and `variables` of the returned mutation are cleared with them, so take the
   * result from `onSuccess` or `mutateAsync`.
   */
  sensitive?: boolean;
}

/**
 * `useMutation` with the dashboard's conventions built in: one error toast from the shell (or
 * none), the caches refreshed, then the success toast.
 *
 * ```ts
 * const remove = useAddonMutation({
 *   mutationFn: (id: string, client) => client.delete(['pools', id]),
 *   errorMessage: 'Could not delete the pool',
 *   success: 'Pool deleted',
 *   invalidate: [poolKey('pools')], // const poolKey = useAddonQueryKey();
 * });
 * ```
 */
export function useAddonMutation<TData = unknown, TVariables = void, TContext = unknown>(
  options: AddonMutationOptions<TData, TVariables, TContext>,
): UseMutationResult<TData, Error, TVariables, TContext> {
  const {
    mutationFn,
    errorMessage,
    success,
    invalidate,
    sensitive = false,
    onMutate,
    onSuccess,
    onSettled,
    ...rest
  } = options;
  const client = useAddonClient();
  const queryClient = useQueryClient();
  const notify = useNotify();
  const latestCall = useRef<object>(null);
  const mutation = useMutation<TData, Error, TVariables, TContext>({
    ...rest,
    ...(sensitive && { gcTime: 0 }),
    mutationFn: (variables) => mutationFn(variables, client),
    // Runs once per call, unlike `mutationFn`, and gets the same context object as `onSettled`.
    onMutate: (variables, context) => {
      latestCall.current = context;
      return onMutate?.(variables, context) as TContext | Promise<TContext>;
    },
    meta: errorMessage === false ? { silent: true } : { errorMessage },
    onSuccess: async (data, variables, ...more) => {
      const keys = typeof invalidate === 'function' ? invalidate(data, variables) : invalidate;
      if (keys?.length) {
        await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      }
      const toast = typeof success === 'function' ? success(data, variables) : success;
      if (typeof toast === 'object') {
        const { message, ...parts } = toast;
        notify.success(message, parts);
      } else if (toast) {
        notify.success(toast);
      }
      await onSuccess?.(data, variables, ...more);
    },
    onSettled: async (...args) => {
      await onSettled?.(...args);
      if (!sensitive) return;
      const context = args[4];
      // The callbacks of `mutate()` run after this returns, so wait for them. `reset` drops the
      // latest call, so an older one that ends must not call it.
      setTimeout(() => {
        if (latestCall.current === context) mutation.reset();
      });
    },
  });
  return mutation;
}
