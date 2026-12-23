import { CheckIcon, CopyIcon, DownloadIcon, EyeIcon, EyeOffIcon } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type * as React from 'react';
import { copyText } from '../lib/clipboard';
import { downloadText } from '../lib/download';
import { cn } from '../lib/utils';
import { Button } from './button';
import { Input } from './input';

type RevealInputProps = Omit<React.ComponentProps<typeof Input>, 'type'>;

function RevealInput({ className, disabled, ...props }: RevealInputProps) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input
        type={shown ? 'text' : 'password'}
        className={cn('pr-10', className)}
        disabled={disabled}
        {...props}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        // 28px inside the 36px input, so the margins around it are even.
        className="absolute top-1/2 right-1 size-7 -translate-y-1/2"
        aria-label={shown ? 'Hide value' : 'Show value'}
        aria-pressed={shown}
        disabled={disabled}
        onClick={() => setShown((current) => !current)}
      >
        {shown ? <EyeOffIcon aria-hidden /> : <EyeIcon aria-hidden />}
      </Button>
    </div>
  );
}

type SecretInputProps = RevealInputProps;

/**
 * An input for secret material that belongs to a workload or integration (tokens, keys). Masked,
 * with a reveal toggle, and browsers and password managers are asked not to fill or store it:
 * this is not the user's own login. For that, use `PasswordInput`.
 */
function SecretInput({ className, ...props }: SecretInputProps) {
  return (
    <RevealInput
      data-slot="secret-input"
      autoComplete="new-password"
      autoCapitalize="off"
      autoCorrect="off"
      spellCheck={false}
      data-1p-ignore
      data-lpignore="true"
      className={cn('font-mono', className)}
      {...props}
    />
  );
}

type PasswordInputProps = RevealInputProps;

/** The user's own password, with a reveal toggle. Password managers stay welcome here. */
function PasswordInput(props: PasswordInputProps) {
  return <RevealInput data-slot="password-input" {...props} />;
}

/** What to do with a secret the backend keeps and never sends back. */
type SecretChange = { action: 'keep' } | { action: 'replace'; value: string } | { action: 'clear' };

interface StoredSecretInputProps extends Omit<SecretInputProps, 'value' | 'onChange' | 'ref'> {
  /** Gets the input, or while there is none the button in its place. */
  ref?: React.Ref<HTMLElement>;
  /** The backend holds a value. Without one this is a plain secret input. */
  stored: boolean;
  value: SecretChange;
  onValueChange: (change: SecretChange) => void;
  /** Offers to remove the stored value. */
  clearable?: boolean;
}

/**
 * A secret that can be written but not read back. While a value is stored it says so and offers
 * to replace (or remove) it, instead of an empty field that leaves open whether empty means
 * "keep" or "delete".
 *
 * While there is no input for a `<label for>`, the buttons are named after `aria-label`,
 * `aria-labelledby` or the element with the id `<id>-label`, which `SettingRow` and the bound
 * fields render.
 */
function StoredSecretInput({
  stored,
  value,
  onValueChange,
  clearable = false,
  disabled,
  ref,
  ...props
}: StoredSecretInputProps) {
  const generatedId = useId();
  const groupId = props.id ?? generatedId;
  const ariaLabel = props['aria-label'];
  const labelId =
    props['aria-labelledby'] ?? (ariaLabel || !props.id ? undefined : `${props.id}-label`);
  const nameId = labelId ?? (ariaLabel ? groupId : undefined);
  const group = {
    role: 'group',
    id: groupId,
    'aria-label': ariaLabel,
    'aria-labelledby': labelId,
    'aria-describedby': props['aria-describedby'],
  } as const;
  /** "Replace" on screen, "Replace API key" for a screen reader. */
  const named = (action: string) => {
    const id = `${generatedId}-${action}`;
    return { id, 'aria-labelledby': nameId ? `${id} ${nameId}` : undefined };
  };

  const main = useRef<HTMLElement | null>(null);
  const setMain = useCallback(
    (element: HTMLElement | null) => {
      main.current = element;
      if (typeof ref === 'function') ref(element);
      else if (ref) ref.current = element;
    },
    [ref],
  );
  // Every button here disappears when pressed, so its replacement gets the focus.
  const moveFocus = useRef(false);
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    main.current?.focus();
  }, [value.action]);
  const change = (next: SecretChange) => {
    moveFocus.current = true;
    onValueChange(next);
  };

  if (stored && value.action === 'keep') {
    return (
      <div {...group} data-slot="stored-secret" className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-sm text-muted-foreground" aria-hidden>
          ••••••••
        </span>
        <span className="text-sm text-muted-foreground">Stored</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          ref={setMain}
          {...named('replace')}
          disabled={disabled}
          onClick={() => change({ action: 'replace', value: '' })}
        >
          Replace
        </Button>
        {clearable ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            {...named('remove')}
            disabled={disabled}
            onClick={() => change({ action: 'clear' })}
          >
            Remove
          </Button>
        ) : null}
      </div>
    );
  }
  if (stored && value.action === 'clear') {
    return (
      <div {...group} data-slot="stored-secret" className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Will be removed when you save</span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          ref={setMain}
          {...named('keep')}
          disabled={disabled}
          onClick={() => change({ action: 'keep' })}
        >
          Keep current
        </Button>
      </div>
    );
  }
  return (
    <div data-slot="stored-secret" className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <SecretInput
          ref={setMain}
          disabled={disabled}
          value={value.action === 'replace' ? value.value : ''}
          onChange={({ target }) =>
            onValueChange(
              // Without a stored value there is no "Keep current", so emptying the input undoes it.
              !stored && target.value === ''
                ? { action: 'keep' }
                : { action: 'replace', value: target.value },
            )
          }
          {...props}
          id={groupId}
        />
      </div>
      {stored ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          {...named('keep')}
          disabled={disabled}
          onClick={() => change({ action: 'keep' })}
        >
          Keep current
        </Button>
      ) : null}
    </div>
  );
}

interface OneTimeSecretProps extends Omit<React.ComponentProps<'div'>, 'children'> {
  /** What the value is: "API key", "Enrollment token". */
  label: string;
  value: string;
  /** Replaces the standard warning that the value is shown only once. */
  description?: React.ReactNode;
  /** File name; adds a download button. */
  downloadAs?: string;
  /** Called once the value was copied or downloaded, to let the user move on. */
  onSecured?: () => void;
}

/**
 * A freshly created secret, shown once with a copy button. If the browser refuses to copy, the
 * value is selected so the user can copy it with the keyboard.
 */
function OneTimeSecret({
  label,
  value,
  description = 'This is the only time it is shown. Copy it now and store it somewhere safe.',
  downloadAs,
  onSecured,
  className,
  ...props
}: OneTimeSecretProps) {
  const code = useRef<HTMLElement>(null);
  const [copy, setCopy] = useState<'copied' | 'refused'>();
  const copyValue = async () => {
    if (await copyText(value)) {
      setCopy('copied');
      onSecured?.();
      return;
    }
    setCopy('refused');
    if (code.current) window.getSelection()?.selectAllChildren(code.current);
  };
  return (
    <div data-slot="one-time-secret" className={cn('space-y-2', className)} {...props}>
      <p className="text-sm font-medium">{label}</p>
      <div className="flex items-start gap-1 rounded-md border bg-muted/50 py-1 pr-1 pl-3">
        <code
          ref={code}
          onCopy={() => {
            // Copying only part of the value does not count.
            if (window.getSelection()?.toString().trim() !== value) return;
            setCopy('copied');
            onSecured?.();
          }}
          className="min-w-0 flex-1 py-1.5 font-mono text-sm break-all select-all"
        >
          {value}
        </code>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Copy ${label}`}
          title={`Copy ${label}`}
          onClick={() => void copyValue()}
        >
          {copy === 'copied' ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
        </Button>
        {downloadAs ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Download ${label}`}
            title={`Download ${label}`}
            onClick={() => {
              downloadText(downloadAs, value);
              onSecured?.();
            }}
          >
            <DownloadIcon aria-hidden />
          </Button>
        ) : null}
      </div>
      <p className="text-sm text-pretty text-muted-foreground">{description}</p>
      <p role="status" className="text-sm text-pretty empty:hidden">
        {copy === 'copied' ? 'Copied.' : null}
        {copy === 'refused'
          ? 'The browser does not allow copying here. The value is selected: press Ctrl+C or Cmd+C.'
          : null}
      </p>
    </div>
  );
}

export { OneTimeSecret, PasswordInput, SecretInput, StoredSecretInput };
export type {
  OneTimeSecretProps,
  PasswordInputProps,
  SecretChange,
  SecretInputProps,
  StoredSecretInputProps,
};
