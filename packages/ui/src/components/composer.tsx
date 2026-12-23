import { ArrowUpIcon, SquareIcon } from 'lucide-react';
import { useId, useImperativeHandle, useRef } from 'react';
import type * as React from 'react';

import { cn } from '../lib/utils';
import { Button } from './button';
import { Kbd } from './kbd';
import { Textarea } from './textarea';

/** What is not listed here goes to the text box: `ref`, `placeholder`, `maxLength`, `autoFocus`. */
interface ComposerProps extends Omit<
  React.ComponentProps<'textarea'>,
  'value' | 'defaultValue' | 'onChange' | 'children' | 'rows' | 'aria-label'
> {
  value: string;
  onValueChange: (value: string) => void;
  /** Gets the text without the space around it. Clear `value` here. */
  onSend: (text: string) => void;
  /** Turns the send button into a stop button while `pending`. */
  onStop?: () => void;
  /** An answer is being written. The next message can be typed but not sent. */
  pending?: boolean;
  disabled?: boolean;
  /**
   * Whether there is something to send, by default any text. For a message that may consist of an
   * attachment only, or that needs a model first.
   */
  canSend?: boolean;
  /** The key that sends. With `mod+enter` (Cmd on a Mac, else Ctrl) Enter starts a new line. */
  submitKey?: 'enter' | 'mod+enter';
  /** Controls below the text, such as a model picker or an attach button. */
  actions?: React.ReactNode;
  /** The accessible name of the text box. */
  label?: string;
  className?: string;
}

/** The message box of a chat. It grows with its text up to 12rem and scrolls from there. */
function Composer({
  value,
  onValueChange,
  onSend,
  onStop,
  pending = false,
  disabled = false,
  canSend,
  submitKey = 'enter',
  actions,
  label = 'Message',
  className,
  onKeyDown,
  ref,
  ...props
}: ComposerProps) {
  const input = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => input.current!, []);
  const hintId = useId();
  const text = value.trim();
  const sendable = !disabled && !pending && (canSend ?? text !== '');

  // Not a <form>: Enter in an input of `actions` would send the message.
  return (
    <div
      data-slot="composer"
      className={cn(
        '@container mx-auto flex w-full max-w-readable shrink-0 flex-col rounded-lg border border-input bg-card shadow-xs transition-[color,box-shadow] has-[textarea:focus-visible]:border-ring has-[textarea:focus-visible]:ring-1 has-[textarea:focus-visible]:ring-ring dark:bg-input/30',
        className,
      )}
    >
      <Textarea
        aria-describedby={hintId}
        {...props}
        ref={input}
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(event) => onValueChange(event.target.value)}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.defaultPrevented || event.key !== 'Enter') return;
          // Enter that confirms the word of an input method. Safari ends the composition before
          // the key event and only leaves the code 229.
          if (event.nativeEvent.isComposing || event.keyCode === 229) return;
          const sends = submitKey === 'enter' ? !event.shiftKey : event.metaKey || event.ctrlKey;
          if (!sends) return;
          event.preventDefault();
          if (sendable) onSend(text);
        }}
        className="max-h-48 min-h-14 resize-none border-0 bg-transparent pt-3 pb-1 shadow-none focus-visible:ring-0 dark:bg-transparent"
      />
      <div className="flex items-end gap-2 p-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{actions}</div>
        <p
          id={hintId}
          className="hidden shrink-0 self-center text-xs text-muted-foreground @lg:block"
        >
          {submitKey === 'enter' ? (
            <>
              <Kbd>Enter</Kbd> to send, <Kbd>Shift</Kbd> + <Kbd>Enter</Kbd> for a new line
            </>
          ) : (
            <>
              <Kbd>{/mac|iphone|ipad/i.test(navigator.platform) ? 'Cmd' : 'Ctrl'}</Kbd> +{' '}
              <Kbd>Enter</Kbd> to send
            </>
          )}
        </p>
        {/* Both buttons give the focus back, because the one that was clicked goes away. */}
        {pending && onStop ? (
          <Button
            key="stop"
            variant="outline"
            size="icon-sm"
            aria-label="Stop"
            onClick={() => {
              onStop();
              input.current?.focus();
            }}
          >
            <SquareIcon aria-hidden className="fill-current" />
          </Button>
        ) : (
          <Button
            key="send"
            size="icon-sm"
            aria-label="Send"
            pending={pending}
            disabled={!sendable}
            onClick={() => {
              onSend(text);
              input.current?.focus();
            }}
          >
            <ArrowUpIcon aria-hidden />
          </Button>
        )}
      </div>
    </div>
  );
}

export { Composer };
export type { ComposerProps };
