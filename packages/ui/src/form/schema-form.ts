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

import { revealSections } from '../components/form-section-reveal';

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

interface FieldProblem {
  /** Below the errors it was collected from; empty for an error of that value itself. */
  path: string;
  message?: string;
}

/** The leaves of RHF's error tree, which nests by path with `type` and `message` on the leaves. */
function collectErrors(errors: unknown, path = ''): FieldProblem[] {
  if (!errors || typeof errors !== 'object') return [];
  const record = errors as Record<string, unknown>;
  // The value may have a member called `type`; that one holds an object.
  if (typeof record.type === 'string' && ('message' in record || 'ref' in record)) {
    return [{ path, message: typeof record.message === 'string' ? record.message : undefined }];
  }
  return Object.entries(record).flatMap(([key, value]) =>
    key === 'ref' || key === 'root' ? [] : collectErrors(value, path ? `${path}.${key}` : key),
  );
}

/** Number of invalid leaf fields. */
function countErrors(errors: unknown): number {
  return collectErrors(errors).length;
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

// A control without `aria-invalid` of its own (an empty list, a stored secret) is found through its
// row. Sections are skipped, because they are marked for the errors of their fields.
const INVALID = '[aria-invalid="true"], [data-invalid="true"]:not([data-slot="form-section"])';
const FOCUSABLE =
  'input:enabled, textarea:enabled, select:enabled, button:enabled, a[href], [tabindex]:not([tabindex="-1"])';

/**
 * Opens the closed sections that hold an invalid field, then scrolls to and focuses the first
 * invalid control, in document order. Call it from an event or a frame callback, not an effect.
 */
function focusFirstInvalid(root: ParentNode | null): boolean {
  const invalid = [...(root?.querySelectorAll<HTMLElement>(INVALID) ?? [])];
  const [first] = invalid;
  if (!first) return false;
  revealSections(invalid);
  const scope = first.matches('[aria-invalid="true"]')
    ? first
    : (first.querySelector<HTMLElement>('[aria-invalid="true"]') ??
      first.querySelector<HTMLElement>('[data-slot="setting-row-control"]') ??
      first);
  const control = scope.matches(FOCUSABLE) ? scope : scope.querySelector<HTMLElement>(FOCUSABLE);
  (control ?? scope).scrollIntoView?.({ block: 'center' });
  control?.focus({ preventScroll: true });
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
    const sent = values === undefined ? undefined : structuredClone(form.getValues());
    const baseline = form.control._defaultValues;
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
    // the leave guard lets go before `onSaved` navigates away. If a refetch arrived before `onSubmit`
    // settled, RHF already has those values as the baseline. They win over what was sent, because
    // the backend may have normalised it. A create form has no saved values to follow, and what was
    // typed (a password, say) must not become the next one's baseline.
    const refetched = form.control._defaultValues !== baseline;
    form.reset(refetched ? undefined : sent, HARD_RESET);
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

export {
  collectErrors,
  countDirty,
  countErrors,
  focusFirstInvalid,
  readFieldErrors,
  useSchemaForm,
};
export type { FieldProblem, SchemaForm, SchemaFormOptions };
