import { CheckIcon, CopyIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { copyText } from '../lib/clipboard';
import { cn } from '../lib/utils';
import { Button } from './button';
import { toast } from './sonner';

export interface CopyButtonProps {
  value: string;
  /** Accessible name; also the tooltip. */
  label?: string;
  /**
   * Visible text next to the icon, for toolbars where a lone icon is too easy to miss. Keep it a
   * prefix of `label` ("Copy" for "Copy logs") so speech input can target the button by what it
   * shows.
   */
  text?: string;
  className?: string;
  size?: 'icon' | 'icon-sm' | 'icon-xs' | 'sm';
  variant?: 'ghost' | 'outline' | 'secondary';
  /** Called after the value reached the clipboard. */
  onCopied?: () => void;
}

export function CopyButton({
  value,
  label = 'Copy to clipboard',
  text,
  className,
  size = text ? 'sm' : 'icon-sm',
  variant = 'ghost',
  onCopied,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    if (!(await copyText(value))) {
      toast.error('Could not copy to the clipboard', {
        description: 'Select the text and press Ctrl+C or Cmd+C.',
      });
      return;
    }
    setCopied(true);
    onCopied?.();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1500);
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={cn(className)}
      aria-label={copied ? 'Copied' : label}
      title={label}
      onClick={() => void copy()}
    >
      {copied ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
      {text ? (copied ? 'Copied' : text) : null}
    </Button>
  );
}
