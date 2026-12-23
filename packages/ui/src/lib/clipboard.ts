/**
 * Copies text, also where `navigator.clipboard` does not exist: browsers offer it on HTTPS and
 * localhost only, and a dashboard in a lab is often opened over plain HTTP. Call it from a click,
 * or the browser refuses. Resolves to whether the text reached the clipboard.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    // Undefined on an insecure origin, whatever its type says.
    await (navigator.clipboard as Clipboard | undefined)?.writeText(text);
    if (navigator.clipboard as Clipboard | undefined) return true;
  } catch {
    // Refused, for example by the permissions policy of an iframe. The old way may still work.
  }
  return copyThroughSelection(text);
}

function copyThroughSelection(text: string): boolean {
  const focused = document.activeElement;
  const field = document.createElement('textarea');
  field.value = text;
  field.readOnly = true;
  field.setAttribute('aria-hidden', 'true');
  field.style.cssText = 'position:fixed;top:0;opacity:0';
  // Inside the open dialog: its focus trap would take the selection back from a field outside.
  (focused?.closest('[role="dialog"], [role="alertdialog"]') ?? document.body).append(field);
  try {
    field.focus({ preventScroll: true });
    field.select();
    // Deprecated, but the only way without a secure context.
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
    if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
  }
}
