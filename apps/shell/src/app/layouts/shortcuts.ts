/** Whether shortcut hints name the Command key. The handlers accept Ctrl and Cmd everywhere. */
export const IS_MAC = /mac|iphone|ipad/i.test(navigator.platform);

/** The key cap text of Mod plus a letter: "⌘K" on Apple devices, "Ctrl K" elsewhere. */
export function modKeyHint(key: string): string {
  return IS_MAC ? `⌘${key.toUpperCase()}` : `Ctrl ${key.toUpperCase()}`;
}
