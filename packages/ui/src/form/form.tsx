import {
  Alert,
  AlertDescription,
  Button,
  ConfirmDialog,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormAlert,
  FormLayout,
  SaveBar,
  SubmitButton,
  UnsavedChangesGuard,
  cn,
  type DialogSize,
  type SaveBarProps,
} from '@oakestra/ui';
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import type * as React from 'react';
import { FormProvider, useFormState, type FieldValues } from 'react-hook-form';

import { useLastWhileOpen } from '../lib/use-last-while-open';
import {
  connectConfirm,
  countDirty,
  countErrors,
  focusFirstInvalid,
  type ConfirmContent,
  type SchemaForm,
} from './schema-form';

/** How a bound field lays itself out when it is not told. */
type FieldLayout = 'row' | 'stack';

interface FormUi {
  form: SchemaForm;
  formId: string;
  layout: FieldLayout;
  readOnly: boolean;
  root: React.RefObject<HTMLFormElement | null>;
}

const FormUiContext = createContext<FormUi | null>(null);

function useFormUi(): FormUi {
  const ui = useContext(FormUiContext);
  if (!ui) throw new Error('Form fields and bars must be rendered inside <Form>.');
  return ui;
}

// The components only read what does not depend on the value types, so one erased type serves
// every form. A method parameter stays bivariant, which is what lets a typed form in.
type AnySchemaForm = SchemaForm<any, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

interface FormProps extends Omit<React.ComponentProps<'form'>, 'onSubmit'> {
  form: AnySchemaForm;
  /** Ask before leaving with unsaved changes. On for pages; dialogs handle closing themselves. */
  guard?: boolean;
  /** Default layout of the bound fields inside: `row` for settings, `stack` for forms. */
  layout?: FieldLayout;
  /** Fields show their values as text and nothing can be saved. */
  readOnly?: boolean;
}

/**
 * The form element for a `useSchemaForm` form. After a failed submit it opens the sections with an
 * invalid field and moves focus to the first one. It is inert while a save runs, because an edit
 * made then would look saved without having been sent. It also renders the `confirm` dialog.
 */
function Form({
  form,
  guard = true,
  layout = 'stack',
  readOnly = false,
  inert = false,
  children,
  ...props
}: FormProps) {
  const root = useRef<HTMLFormElement>(null);
  const formId = useId();
  const { submitCount, errors, isDirty, isSubmitting } = useFormState({ control: form.control });
  const errorCount = countErrors(errors);

  const handled = useRef(0);
  useEffect(() => {
    if (submitCount === handled.current) return;
    handled.current = submitCount;
    if (errorCount === 0) return;
    // One frame later, because opening the closed sections cannot happen inside an effect.
    const frame = requestAnimationFrame(() => focusFirstInvalid(root.current));
    return () => cancelAnimationFrame(frame);
  }, [submitCount, errorCount]);

  const [question, setQuestion] = useState<{
    content: ConfirmContent;
    answer: (confirmed: boolean) => void;
  } | null>(null);
  const { control } = form as SchemaForm;
  useEffect(
    () => connectConfirm(control, (content, answer) => setQuestion({ content, answer })),
    [control],
  );
  const answer = (confirmed: boolean) => {
    setQuestion(null);
    question?.answer(confirmed);
  };

  // An inert form loses the focus. Give it back, unless a failure has already moved it. A question
  // in between keeps it for the save that may follow.
  const focusedAtSubmit = useRef<Element | null>(null);
  const asking = question !== null;
  useEffect(() => {
    if (isSubmitting || asking) return;
    const element = focusedAtSubmit.current;
    focusedAtSubmit.current = null;
    // The closing question cannot focus the inert form and falls back to an element around it.
    if (element instanceof HTMLElement && document.activeElement?.contains(element)) {
      element.focus({ preventScroll: true });
    }
  }, [isSubmitting, asking]);

  const ui = useMemo<FormUi>(
    () => ({ form: form as SchemaForm, formId, layout, readOnly, root }),
    [form, formId, layout, readOnly],
  );

  return (
    <FormProvider {...(form as SchemaForm)}>
      <FormUiContext.Provider value={ui}>
        {/* Outside the form: `inert` also hides the save bar and the pending button from screen
            readers. Before it, so the form stays the last child, which `Page fill` stretches. */}
        <span role="status" className="sr-only">
          {isSubmitting ? 'Saving...' : null}
        </span>
        <form
          ref={root}
          noValidate
          data-slot="form"
          inert={inert || isSubmitting}
          onSubmit={(event) => {
            // A dialog's form sits inside the page's React tree; its submit must not reach a
            // form around the dialog trigger.
            event.stopPropagation();
            if (readOnly) {
              event.preventDefault();
              return;
            }
            focusedAtSubmit.current = document.activeElement;
            void form.submit(event);
          }}
          {...props}
        >
          {children}
        </form>
        <ConfirmDialog
          open={asking}
          onOpenChange={(open) => !open && answer(false)}
          title={question?.content.title}
          description={question?.content.description}
          confirmLabel={question?.content.confirmLabel}
          destructive={question?.content.destructive}
          onConfirm={() => answer(true)}
        />
        <UnsavedChangesGuard when={guard && !readOnly && isDirty && !isSubmitting} />
      </FormUiContext.Provider>
    </FormProvider>
  );
}

interface FormServerAlertProps {
  /** Says what failed: "Could not save the settings". */
  title: React.ReactNode;
}

const MAX_PROBLEMS = 5;

/**
 * The save failure that belongs to no field, with the server's field errors that no control shows.
 * Takes focus when it appears.
 */
function FormServerAlert({ title }: FormServerAlertProps) {
  const { form } = useFormUi();
  const alert = useRef<HTMLDivElement>(null);
  const error = form.serverError;
  useEffect(() => {
    if (error === undefined) return;
    alert.current?.scrollIntoView?.({ block: 'center' });
    alert.current?.focus({ preventScroll: true });
  }, [error]);
  if (error === undefined) return null;
  // `services.0.image` reads `services[0].image`, as in the message of an `ApiError`.
  const problems = form.serverProblems.map(({ path, message }) =>
    path ? `${path.replace(/\.(\d+)(?=\.|$)/g, '[$1]')}: ${message}` : (message ?? ''),
  );
  if (problems.length === 0) return <FormAlert ref={alert} title={title} error={error} />;
  const message = error instanceof Error ? error.message : '';
  const more = problems.length - MAX_PROBLEMS;
  return (
    <FormAlert ref={alert} title={title}>
      {/* `ApiError` puts the field errors into its message when the body has none of its own. */}
      {message && !problems.some((problem) => message.includes(problem)) ? <p>{message}</p> : null}
      <ul className="list-disc space-y-1 pl-4 break-words">
        {problems.slice(0, MAX_PROBLEMS).map((problem) => (
          <li key={problem}>{problem}</li>
        ))}
        {more > 0 ? <li>and {more} more</li> : null}
      </ul>
    </FormAlert>
  );
}

interface FormSaveBarProps extends Omit<
  SaveBarProps,
  'dirtyCount' | 'errorCount' | 'onShowErrors' | 'pending' | 'onDiscard'
> {
  /**
   * `edit` counts unsaved changes and offers Discard. `create` has nothing saved to compare with:
   * saving is always possible and `cancel` is the way out.
   */
  mode?: 'edit' | 'create';
}

/** `SaveBar` fed from the form around it. */
function FormSaveBar({ mode = 'edit', ...props }: FormSaveBarProps) {
  const { form, root } = useFormUi();
  const { dirtyFields, errors, isSubmitting, submitCount } = useFormState({
    control: form.control,
  });
  return (
    <SaveBar
      dirtyCount={mode === 'edit' ? countDirty(dirtyFields) : undefined}
      errorCount={submitCount > 0 ? countErrors(errors) : 0}
      onShowErrors={() => focusFirstInvalid(root.current)}
      pending={isSubmitting}
      onDiscard={mode === 'edit' ? form.discard : undefined}
      {...props}
    />
  );
}

interface SettingsFormProps extends Omit<FormProps, 'layout' | 'title'> {
  /** Title of the alert when saving fails. */
  errorTitle?: React.ReactNode;
  submitLabel?: string;
  /** Shown above the sections in `readOnly` mode. */
  readOnlyNotice?: React.ReactNode;
  /** `false` never shows the section outline. */
  outline?: 'auto' | false;
}

/**
 * A settings page body: `FormSection`s in a layout with an outline, a failure alert and the save
 * bar. Bound fields inside render as setting rows. With `readOnly` the values are text and the
 * bar is gone.
 */
function SettingsForm({
  errorTitle = 'Could not save the changes',
  submitLabel,
  readOnlyNotice = 'Only an administrator can change these settings.',
  outline = 'auto',
  readOnly = false,
  className,
  children,
  ...props
}: SettingsFormProps) {
  return (
    <Form
      layout="row"
      readOnly={readOnly}
      className={cn('flex min-w-0 flex-col gap-6', className)}
      {...props}
    >
      {readOnly && readOnlyNotice ? (
        <Alert variant="info">
          <AlertDescription>{readOnlyNotice}</AlertDescription>
        </Alert>
      ) : null}
      <FormServerAlert title={errorTitle} />
      <FormLayout outline={outline}>{children}</FormLayout>
      {readOnly ? null : <FormSaveBar submitLabel={submitLabel} />}
    </Form>
  );
}

interface FormDialogProps<TInput extends FieldValues = FieldValues, TOutput = TInput> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  form: SchemaForm<TInput, TOutput>;
  title: React.ReactNode;
  description?: React.ReactNode;
  size?: DialogSize;
  /** Title of the alert when saving fails. */
  errorTitle?: React.ReactNode;
  submitLabel?: string;
  pendingLabel?: string;
  cancelLabel?: string;
  children: React.ReactNode;
}

/**
 * A dialog that is a form: title on top, the fields scroll, the buttons stay at the bottom. While
 * there are unsaved edits or a save is running, Escape and clicks outside do not close it, so
 * nothing typed is lost by accident; Cancel always works. Closing puts the form back to its
 * starting values, and its text does not change while it fades out.
 */
function FormDialog<TInput extends FieldValues = FieldValues, TOutput = TInput>({
  open,
  onOpenChange,
  form,
  ...content
}: FormDialogProps<TInput, TOutput>) {
  const {
    title,
    description,
    size = 'md',
    errorTitle = 'Could not save',
    submitLabel = 'Save changes',
    pendingLabel = 'Saving...',
    cancelLabel = 'Cancel',
    children,
  } = useLastWhileOpen(open, content);
  const { isDirty, isSubmitting } = useFormState({ control: form.control });

  const close = () => {
    if (isSubmitting) return;
    form.discard();
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) onOpenChange(true);
        else close();
      }}
    >
      <DialogContent size={size} dismissible={!isDirty && !isSubmitting}>
        {/* `contents`: header, body and footer lay out as children of the dialog itself. */}
        <Form form={form} guard={false} inert={!open} className="contents">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          <DialogBody className="flex flex-col gap-5">
            <FormServerAlert title={errorTitle} />
            {children}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSubmitting} onClick={close}>
              {cancelLabel}
            </Button>
            <SubmitButton pending={isSubmitting} pendingLabel={pendingLabel}>
              {submitLabel}
            </SubmitButton>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export { Form, FormDialog, FormSaveBar, FormServerAlert, SettingsForm, useFormUi };
export type {
  FieldLayout,
  FormDialogProps,
  FormProps,
  FormSaveBarProps,
  FormServerAlertProps,
  SettingsFormProps,
};
