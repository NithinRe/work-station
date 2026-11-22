// Global keyboard shortcuts (/, n, u, e, arrows, Esc) must not fire while the user is
// typing into a form control.
const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (TYPING_TAGS.has(target.tagName)) return true;
  // Checked two ways: `isContentEditable` is the live DOM computation a real
  // browser gives us; the attribute check is a direct fallback so this stays
  // testable without a full layout engine (jsdom doesn't compute the former).
  if (target.isContentEditable) return true;
  const attr = target.getAttribute('contenteditable');
  return attr === '' || attr === 'true';
}
