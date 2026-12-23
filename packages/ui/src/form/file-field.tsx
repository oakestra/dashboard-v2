import { Button, cn, formatBytes } from '@oakestra/ui';
import { FileIcon, UploadIcon, XIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import type * as React from 'react';

import { FieldShell, type BoundFieldProps } from './fields';
import { useFormUi } from './form';

interface FileFieldProps extends Omit<BoundFieldProps, 'resetTo' | 'resetLabel'> {
  /** Like `accept` of a file input: `.pem,.key` or `image/*`. Dropped files are checked too. */
  accept?: string;
  /** The largest file that can be chosen. The backend still has to check it. */
  maxBytes?: number;
}

/** What `accept` of a file input means, for files that did not come through the picker. */
function isAccepted(file: File, accept: string): boolean {
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  const rules = accept
    .toLowerCase()
    .split(',')
    .map((rule) => rule.trim())
    .filter(Boolean);
  if (rules.length === 0) return true;
  return rules.some((rule) => {
    if (rule.startsWith('.')) return name.endsWith(rule);
    if (rule === '*/*') return true;
    return rule.endsWith('/*') ? type.startsWith(rule.slice(0, -1)) : type === rule;
  });
}

function problemOf(file: File, accept?: string, maxBytes?: number): string | undefined {
  if (accept && !isAccepted(file, accept)) {
    return `${file.name} has the wrong type. Choose ${accept.split(/\s*,\s*/).join(', ')}.`;
  }
  if (file.size === 0) return `${file.name} is empty.`;
  if (maxBytes !== undefined && file.size > maxBytes) {
    return `${file.name} is larger than ${formatBytes(maxBytes)}.`;
  }
  return undefined;
}

const hasFiles = (event: React.DragEvent) => event.dataTransfer.types.includes('Files');

/**
 * One file, by picker or drop. The form value is the `File`, or `null` for none; read it in
 * `onSubmit`. A file that is empty, too large or of another type is refused with a message, and the
 * one chosen before stays.
 */
function FileField({ accept, maxBytes, ...shell }: FileFieldProps) {
  const { form } = useFormUi();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  return (
    <FieldShell
      {...shell}
      control="below"
      readOnlyText={(value) => (value instanceof File ? value.name : '-')}
    >
      {(field, control) => {
        const file = field.value instanceof File ? field.value : null;
        const promptId = `${control.id}-prompt`;
        const detailId = `${control.id}-detail`;

        const refuse = (message: string) => form.setError(field.name, { type: 'file', message });
        const change = (next: File | null) => {
          // Nothing revalidates before the first submit, so the message about a refused file
          // would stay.
          form.clearErrors(field.name);
          field.onChange(next);
        };
        const pick = (next: File) => {
          const problem = problemOf(next, accept, maxBytes);
          if (problem) refuse(problem);
          else change(next);
        };
        const drop = (event: React.DragEvent) => {
          if (!hasFiles(event)) return;
          event.preventDefault();
          setDragging(false);
          if (control.disabled) return;
          const { files, items } = event.dataTransfer;
          if (files.length > 1) refuse('Drop one file at a time.');
          else if (items?.[0]?.webkitGetAsEntry?.()?.isDirectory) {
            refuse('Drop a file, not a folder.');
          } else if (files[0]) pick(files[0]);
        };

        return (
          <div
            data-slot="file-field"
            data-dragging={dragging || undefined}
            className={cn(
              'relative flex min-h-16 min-w-0 items-center rounded-md border border-dashed border-input bg-card text-sm transition-colors has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-1 has-[input:focus-visible]:ring-ring dark:bg-input/30',
              file && 'border-solid',
              control['aria-invalid'] &&
                'border-destructive has-[input:focus-visible]:border-destructive has-[input:focus-visible]:ring-destructive',
              dragging && 'border-ring bg-accent',
              control.disabled && 'opacity-50',
            )}
            onDragOver={(event) => {
              if (!hasFiles(event)) return;
              // Also when disabled: otherwise the browser leaves the page to open the file.
              event.preventDefault();
              event.dataTransfer.dropEffect = control.disabled ? 'none' : 'copy';
              if (!control.disabled) setDragging(true);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                setDragging(false);
              }
            }}
            onDrop={drop}
          >
            {/* Stays in place with a file chosen, so the label and the keyboard still reach it. */}
            <input
              {...control}
              ref={(element) => {
                input.current = element;
                field.ref(element);
              }}
              type="file"
              name={field.name}
              accept={accept}
              className="sr-only"
              aria-labelledby={file ? `${control.id}-label` : `${control.id}-label ${promptId}`}
              aria-describedby={
                [file || maxBytes !== undefined ? detailId : null, control['aria-describedby']]
                  .filter(Boolean)
                  .join(' ') || undefined
              }
              onClick={(event) => {
                // Choosing the same file again, edited meanwhile, must fire a change.
                event.currentTarget.value = '';
              }}
              onChange={(event) => {
                const next = event.target.files?.[0];
                if (next) pick(next);
              }}
              onBlur={field.onBlur}
            />
            {file ? (
              <div className="flex min-w-0 flex-1 items-center gap-2 py-1.5 pr-1.5 pl-3">
                <FileIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                <span id={detailId} className="flex min-w-0 flex-1 items-baseline gap-2">
                  <span className="truncate" title={file.name}>
                    {file.name}
                  </span>{' '}
                  <span className="shrink-0 text-muted-foreground tabular-nums">
                    {formatBytes(file.size)}
                  </span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${file.name}`}
                  disabled={control.disabled}
                  onClick={() => {
                    change(null);
                    // The button is gone with the file; the focus must not go with it.
                    input.current?.focus();
                  }}
                >
                  <XIcon aria-hidden />
                </Button>
              </div>
            ) : (
              <label
                htmlFor={control.id}
                className={cn(
                  'flex min-w-0 flex-1 items-center gap-2 self-stretch px-3 py-2',
                  !control.disabled && 'cursor-pointer',
                )}
              >
                <UploadIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                <span className="flex min-w-0 flex-col">
                  <span id={promptId}>Choose a file or drop it here</span>
                  {maxBytes !== undefined ? (
                    <span id={detailId} className="text-xs text-muted-foreground">
                      At most {formatBytes(maxBytes)}
                    </span>
                  ) : null}
                </span>
              </label>
            )}
          </div>
        );
      }}
    </FieldShell>
  );
}

export { FileField };
export type { FileFieldProps };
