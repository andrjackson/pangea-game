/** Keyboard shortcuts: the list shown in the rules reference, and the key filter both listeners use. */

export const BUILD_KEYS = ['1', '2', '3', '4', '5', '6', '7'] as const;

export const SHORTCUTS: { keys: string; what: string }[] = [
  { keys: 'R', what: 'Roll the dice' },
  { keys: 'E', what: 'End your turn' },
  { keys: '1 – 7', what: 'Road, Settlement, City, Wall, Knight, Activate, Promote (press again to put it down)' },
  { keys: 'M', what: 'Move a knight' },
  { keys: '+ / −', what: 'Zoom the board in and out' },
  { keys: 'Esc', what: 'Cancel what you picked, or close a window' },
  { keys: '?', what: 'Open this rules reference' },
];

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/**
 * The key a game shortcut should react to, or null when it should be left alone:
 * while typing, with Ctrl/Cmd/Alt held (browser shortcuts), or while a window is open
 * (Esc is the exception; windows handle it themselves).
 */
export function shortcutKey(e: KeyboardEvent): string | null {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return null;
  if (e.key === 'Escape') return e.key;
  if (document.querySelector('.modal-backdrop')) return null;
  return e.key.length === 1 ? e.key.toLowerCase() : e.key;
}
