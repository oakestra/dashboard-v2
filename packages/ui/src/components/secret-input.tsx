import { DownloadIcon, EyeIcon, EyeOffIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type * as React from 'react';
import { downloadText } from '../lib/download';
import { cn } from '../lib/utils';
import { Button } from './button';
import { CopyButton } from './copy-button';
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

interface StoredSecretInputProps extends Omit<SecretInputProps, 'value' | 'onChange'> {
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
 */
function StoredSecretInput({
  stored,
  value,
  onValueChange,
  clearable = false,
  disabled,
  ...props
}: StoredSecretInputProps) {
  const input = useRef<HTMLInputElement>(null);
  // Set by "Replace": the field that appears in its place takes the focus the button had.
  const focusInput = useRef(false);
  useEffect(() => {
    if (focusInput.current && value.action === 'replace') {
      focusInput.current = false;
      input.current?.focus();
    }
  }, [value.action]);

  if (stored && value.action === 'keep') {
    return (
      <div data-slot="stored-secret" className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-sm text-muted-foreground" aria-hidden>
          ••••••••
        </span>
        <span className="text-sm text-muted-foreground">Stored</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => {
            focusInput.current = true;
            onValueChange({ action: 'replace', value: '' });
          }}
        >
          Replace
        </Button>
        {clearable ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => onValueChange({ action: 'clear' })}
          >
            Remove
          </Button>
        ) : null}
      </div>
    );
  }
  if (stored && value.action === 'clear') {
    return (
      <div data-slot="stored-secret" className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Will be removed when you save</span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled}
          onClick={() => onValueChange({ action: 'keep' })}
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
          ref={input}
          disabled={disabled}
          value={value.action === 'replace' ? value.value : ''}
          onChange={(event) => onValueChange({ action: 'replace', value: event.target.value })}
          {...props}
        />
      </div>
      {stored ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled}
          onClick={() => onValueChange({ action: 'keep' })}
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

/** A freshly created secret, shown exactly once with a way to copy it. */
function OneTimeSecret({
  label,
  value,
  description = 'This is the only time it is shown. Copy it now and store it somewhere safe.',
  downloadAs,
  onSecured,
  className,
  ...props
}: OneTimeSecretProps) {
  return (
    <div data-slot="one-time-secret" className={cn('space-y-2', className)} {...props}>
      <p className="text-sm font-medium">{label}</p>
      <div className="flex items-start gap-1 rounded-md border bg-muted/50 py-1 pr-1 pl-3">
        <code className="min-w-0 flex-1 py-1.5 font-mono text-sm break-all">{value}</code>
        <CopyButton value={value} label={`Copy ${label}`} onCopied={onSecured} />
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
