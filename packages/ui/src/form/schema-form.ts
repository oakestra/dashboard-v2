import type { StandardSchemaV1 } from '@standard-schema/spec';
import { standardSchemaResolver } from '@hookform/resolvers/standard-schema';
import { useState } from 'react';
import type * as React from 'react';
import {
  get,
  useForm,
  type DefaultValues,
  type FieldValues,
  type Path,
  type UseFormReturn,
} from 'react-hook-form';

interface SchemaFormOptions<TInput extends FieldValues, TOutput, TResult = unknown> {
  /**
   * Any Standard Schema (zod 4, valibot, arktype). It validates on submit; after the first
   * failed submit every change revalidates, so errors go away as they are fixed.
   */
  schema: StandardSchemaV1<TInput, TOutput>;
  /**
   * The saved values, usually query data. The form follows them when they change (a refetch)
   * but keeps what the user edited. Use this for settings; `defaultValues` for a create form.
   */
  values?: TInput;
  defaultValues?: DefaultValues<TInput>;
  /**
   * Saves. Throw (or reject) to fail: `fieldErrors` on the error (`ApiError` has them) land on
   * their fields, anything else is shown above the form. Give the mutation `meta.silent`, the
   * form shows the failure itself.
   */
  onSubmit: (values: TOutput) => TResult | Promise<TResult>;
  /**
   * After a successful save, with what `onSubmit` returned (the created record, for one). By then
   * the form is clean again: with `values` the saved values are its new baseline, without them (a
   * create form) it is back at `defaultValues`, ready for the next one.
   */
  onSaved?: (values: TOutput, result: TResult) => void;
  /** Renames a server field path to a form field name, or drops it with `undefined`. */
  mapServerField?: (path: string) => string | undefined;
}

interface SchemaForm<
  TInput extends FieldValues = FieldValues,
  TOutput = TInput,
> extends UseFormReturn<TInput, unknown, TOutput> {
  /** Validates and saves. `Form` wires it to the form element. */
  submit: (event?: React.BaseSyntheticEvent) => Promise<void>;
  /** The last save failure that could not be attached to a field. */
  serverError: unknown;
  /** Puts the saved values back and drops errors. */
  discard: () => void;
}

/** `fieldErrors` of a failed request: field path to message(s). `ApiError` carries them. */
function readFieldErrors(error: unknown): Record<string, string> {
  const raw = (error as { fieldErrors?: unknown } | null)?.fieldErrors;
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<string, string> = {};
  for (const [path, message] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof message === 'string') result[path] = message;
    else if (Array.isArray(message) && message.length > 0) result[path] = message.join(' ');
  }
  return result;
}

/** Number of invalid leaf fields; RHF nests errors by path, with `message` on the leaves. */
function countErrors(errors: unknown): number {
  if (!errors || typeof errors !== 'object') return 0;
  const record = errors as Record<string, unknown>;
  if ('type' in record && ('message' in record || 'ref' in record)) return 1;
  return Object.entries(record).reduce(
    (sum, [key, value]) => (key === 'ref' || key === 'root' ? sum : sum + countErrors(value)),
    0,
  );
}

/** Number of changed leaf fields in RHF's `dirtyFields` tree. */
function countDirty(dirty: unknown): number {
  if (dirty === true) return 1;
  if (!dirty || typeof dirty !== 'object') return 0;
  return Object.values(dirty as Record<string, unknown>).reduce<number>(
    (sum, value) => sum + countDirty(value),
    0,
  );
}

/** Scrolls to and focuses the first invalid control, in document order. */
function focusFirstInvalid(root: ParentNode | null): boolean {
  const target = root?.querySelector<HTMLElement>('[aria-invalid="true"]');
  if (!target) return false;
  target.scrollIntoView?.({ block: 'center' });
  target.focus({ preventScroll: true });
  return true;
}

// RHF merges `resetOptions` into every `reset()` call, not only into the one that follows new
// `values`. A save or a discard must drop the edits that option is there to keep.
const HARD_RESET = { keepDirtyValues: false } as const;

/**
 * React Hook Form set up the way every form in the dashboard behaves: validate on submit and then
 * live, keep edits across refetches, take the saved values as the new baseline, and put server
 * errors on their fields.
 */
function useSchemaForm<TInput extends FieldValues, TOutput = TInput, TResult = unknown>(
  options: SchemaFormOptions<TInput, TOutput, TResult>,
): SchemaForm<TInput, TOutput> {
  const { schema, values, defaultValues, onSubmit, onSaved, mapServerField } = options;
  const [serverError, setServerError] = useState<unknown>(undefined);
  const form = useForm<TInput, unknown, TOutput>({
    resolver: standardSchemaResolver(schema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    values,
    defaultValues,
    resetOptions: { keepDirtyValues: true },
    // `Form` focuses the first invalid control itself, after closed sections have opened.
    shouldFocusError: false,
  });

  const submit = form.handleSubmit(async (output) => {
    setServerError(undefined);
    let result: TResult;
    try {
      result = await onSubmit(output);
    } catch (error) {
      let unplaced = false;
      const fieldErrors = Object.entries(readFieldErrors(error));
      for (const [path, message] of fieldErrors) {
        const name = mapServerField ? mapServerField(path) : path;
        // Only a path the form has a value for can show the message next to a control.
        if (name !== undefined && get(form.getValues(), name) !== undefined) {
          form.setError(name as Path<TInput>, { type: 'server', message });
        } else {
          unplaced = true;
        }
      }
      if (fieldErrors.length === 0 || unplaced) setServerError(error);
      return;
    }
    // What was just saved is the new "unchanged": the bar goes back to "No unsaved changes" and
    // the leave guard lets go before `onSaved` navigates away. A create form has no saved values
    // to follow, and what was typed (a password, say) must not become the next one's baseline.
    form.reset(values === undefined ? undefined : form.getValues(), HARD_RESET);
    onSaved?.(output, result);
  });

  return {
    ...form,
    submit,
    serverError,
    discard: () => {
      setServerError(undefined);
      form.reset(undefined, HARD_RESET);
    },
  };
}

export { countDirty, countErrors, focusFirstInvalid, readFieldErrors, useSchemaForm };
export type { SchemaForm, SchemaFormOptions };
