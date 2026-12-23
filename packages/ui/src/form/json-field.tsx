import { Textarea, cn } from '@oakestra/ui';
import type * as React from 'react';

import { FieldShell, split, type BoundFieldProps } from './fields';

interface JsonFieldProps
  extends
    BoundFieldProps,
    Omit<React.ComponentProps<typeof Textarea>, 'name' | 'value' | 'onChange'> {}

/**
 * JSON written by hand. The value is the text as typed, so a half finished edit is never lost;
 * check it in the schema with `parseJson`.
 */
function JsonField({ className, ...props }: JsonFieldProps) {
  const { shell, rest } = split(props);
  return (
    <FieldShell
      {...shell}
      control="below"
      readOnlyText={(value) =>
        value ? (
          <span className="block font-mono text-xs break-words whitespace-pre-wrap">
            {value as string}
          </span>
        ) : (
          '-'
        )
      }
    >
      {(field, control) => (
        <Textarea
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          {...rest}
          {...control}
          // A Textarea grows with its content, so one with a long placeholder would collapse on the
          // first character. Below `md` the text stays at 16px, or iOS zooms in on focus.
          className={cn('field-sizing-fixed min-h-64 font-mono md:text-xs', className)}
          name={field.name}
          ref={field.ref}
          value={(field.value as string | undefined) ?? ''}
          onChange={field.onChange}
          onBlur={field.onBlur}
        />
      )}
    </FieldShell>
  );
}

export { JsonField };
export type { JsonFieldProps };
