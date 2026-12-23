import type { StandardSchemaV1 } from '@standard-schema/spec';
import { standardSchemaResolver } from '@hookform/resolvers/standard-schema';
import { useState } from 'react';
import type * as React from 'react';
import {
  get,
  set,
  useForm,
  type Control,
  type DefaultValues,
  type FieldValues,
  type Path,
  type UseFormReturn,
} from 'react-hook-form';

import { revealSections } from '../components/form-section-reveal';

/** What the dialog says that asks before a save. */
interface ConfirmContent {
  title: React.ReactNode;
  description: React.ReactNode;
  confirmLabel: string;
  /** Styles the confirm button as destructive. */
  destructive?: boolean;
}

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
   * Asks before saving when it returns something to ask, `null` saves right away. Gets the
   * validated values. Declining sends nothing and keeps the draft. `Form` renders the dialog.
   */
  confirm?: (values: TOutput) => ConfirmContent | null;
  /**
   * After a successful save, with what `onSubmit` returned (the created record, for one). By then
   * the form is clean again: with `values` the saved values are its new baseline, without them (a
   * create form) it is back at `defaultValues`, ready for the next one.
   */
  onSaved?: (values: TOutput, result: TResult) => void;
  /**
   * Renames a server field path to a form field name. Return `undefined` when no field stands for
   * it; `FormServerAlert` then lists the error.
   */
  mapServerField?: (path: string) => string | undefined;
}

interface SchemaForm<
  TInput extends FieldValues = FieldValues,
  TOutput = TInput,
> extends UseFormReturn<TInput, unknown, TOutput> {
  /** Validates, asks `confirm` and saves. `Form` wires it to the form element. */
  submit: (event?: React.BaseSyntheticEvent) => Promise<void>;
  /** The last save failure that could not be attached to a field. */
  serverError: unknown;
  /** The field errors of that failure that no control shows. */
  serverProblems: readonly FieldProblem[];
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
  /** Relative to the value the errors belong to; empty for an error of that value itself. */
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

type Ask = (content: ConfirmContent, answer: (confirmed: boolean) => void) => void;

/** What `Form` and the fields tell `useSchemaForm`, which runs above them. */
interface FormParts {
  ask?: Ask;
  storedSecrets: Set<string>;
}

// Keyed by the control, the one part of a form object that stays the same between renders.
const formParts = new WeakMap<object, FormParts>();

function partsOf(control: object): FormParts {
  let parts = formParts.get(control);
  if (!parts) {
    parts = { storedSecrets: new Set() };
    formParts.set(control, parts);
  }
  return parts;
}

/** Lets a mounted `Form` ask the question of `confirm`. Returns the cleanup. */
function connectConfirm(control: object, ask: Ask): () => void {
  const parts = partsOf(control);
  parts.ask = ask;
  return () => {
    if (parts.ask === ask) parts.ask = undefined;
  };
}

/** The name is kept when the field unmounts: its value stays in the form and is still sent. */
function registerStoredSecret(control: object, name: string): void {
  partsOf(control).storedSecrets.add(name);
}

/** Puts every stored secret in `values` back to `keep`, or the next save would send it again. */
function keepStoredSecrets(control: object, values: FieldValues): void {
  for (const name of partsOf(control).storedSecrets) {
    // A row of a list may be gone, or another one may have moved to its place.
    const change: unknown = get(values, name);
    if (change && typeof change === 'object' && 'action' in change)
      set(values, name, { action: 'keep' });
  }
}

/** Whether a mounted control is bound to the path or to a value around it (a list to `args.1`). */
function hasControl(control: Pick<Control, '_fields'>, name: string): boolean {
  const segments = name.split('.');
  return segments.some((_, index) => {
    const path = segments.slice(0, index + 1).join('.');
    return get(control._fields, `${path}._f.mount`) === true;
  });
}

// RHF merges `resetOptions` into every `reset()` call, not only into the one that follows new
// `values`. A save or a discard must drop the edits that option is there to keep.
const HARD_RESET = { keepDirtyValues: false } as const;

interface Failure {
  error: unknown;
  problems: readonly FieldProblem[];
}
const NO_FAILURE: Failure = { error: undefined, problems: [] };

/**
 * React Hook Form set up the way every form in the dashboard behaves: validate on submit and then
 * live, keep edits across refetches, take the saved values as the new baseline, and put server
 * errors on their fields.
 */
function useSchemaForm<TInput extends FieldValues, TOutput = TInput, TResult = unknown>(
  options: SchemaFormOptions<TInput, TOutput, TResult>,
): SchemaForm<TInput, TOutput> {
  const { schema, values, defaultValues, onSubmit, confirm, onSaved, mapServerField } = options;
  const [failure, setFailure] = useState<Failure>(NO_FAILURE);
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

  const save = async (output: TOutput) => {
    setFailure(NO_FAILURE);
    const sent = values === undefined ? undefined : structuredClone(form.getValues());
    const baseline = form.control._defaultValues;
    let result: TResult;
    try {
      result = await onSubmit(output);
    } catch (error) {
      const problems: FieldProblem[] = [];
      const fieldErrors = Object.entries(readFieldErrors(error));
      for (const [path, message] of fieldErrors) {
        const name = mapServerField ? mapServerField(path) : path;
        const known = name !== undefined && get(form.getValues(), name) !== undefined;
        // Set without a control too: a hand-built one may read `formState.errors`.
        if (known) form.setError(name as Path<TInput>, { type: 'server', message });
        if (!known || !hasControl(form.control, name)) problems.push({ path, message });
      }
      if (fieldErrors.length === 0 || problems.length > 0) setFailure({ error, problems });
      return;
    }
    // What was just saved is the new "unchanged": the bar goes back to "No unsaved changes" and
    // the leave guard lets go before `onSaved` navigates away. If a refetch arrived before `onSubmit`
    // settled, RHF already has those values as the baseline. They win over what was sent, because
    // the backend may have normalised it. A create form has no saved values to follow, and what was
    // typed (a password, say) must not become the next one's baseline.
    const refetched = form.control._defaultValues !== baseline;
    if (sent) keepStoredSecrets(form.control, sent);
    form.reset(refetched ? undefined : sent, HARD_RESET);
    onSaved?.(output, result);
  };

  const submit = async (event?: React.BaseSyntheticEvent) => {
    let answered = Promise.resolve();
    await form.handleSubmit((output) => {
      const content = confirm?.(output);
      if (!content) return save(output);
      const { ask } = partsOf(form.control);
      if (!ask) throw new Error('`confirm` needs the form to be rendered in <Form>.');
      // Not awaited in here: the form would count as saving while the question is open.
      answered = new Promise((resolve) => {
        ask(content, (confirmed) => resolve(confirmed ? form.handleSubmit(save)() : undefined));
      });
    })(event);
    await answered;
  };

  return {
    ...form,
    submit,
    serverError: failure.error,
    serverProblems: failure.problems,
    discard: () => {
      setFailure(NO_FAILURE);
      form.reset(undefined, HARD_RESET);
    },
  };
}

export {
  collectErrors,
  connectConfirm,
  countDirty,
  countErrors,
  focusFirstInvalid,
  readFieldErrors,
  registerStoredSecret,
  useSchemaForm,
};
export type { ConfirmContent, FieldProblem, SchemaForm, SchemaFormOptions };
