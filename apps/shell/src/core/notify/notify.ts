import type { Notify, NotifyOptions } from '@oakestra/dashboard-sdk';
import { toast } from '@oakestra/ui';

/** Time to read the toast, decide and reach its button; Sonner's default is 4 seconds. */
const ACTION_TOAST_MS = 10_000;

function toastOptions({ id, description, action }: NotifyOptions = {}) {
  return {
    ...(id !== undefined && { id }),
    // Always set: Sonner merges a toast into the one with the same id and would keep its button.
    description,
    action: action && { label: action.label, onClick: () => action.onClick() },
    duration: action && ACTION_TOAST_MS,
  };
}

export const notify: Notify = {
  success: (message, options) => toast.success(message, toastOptions(options)),
  info: (message, options) => toast.info(message, toastOptions(options)),
  warning: (message, options) => toast.warning(message, toastOptions(options)),
  error: (message, options) => toast.error(message, toastOptions(options)),
};

/** A sticky toast with a reload button, for changes that cannot be applied to the running page. */
export function notifyReloadRequired(id: string, message: string, description?: string): void {
  toast.info(message, {
    id,
    description,
    duration: Number.POSITIVE_INFINITY,
    action: { label: 'Reload', onClick: () => window.location.reload() },
  });
}
