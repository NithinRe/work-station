// Compact-pass dialog sizing: the pixel widths below are the preferred size on the
// owner's own laptop (1440x780 viewport), not a fixed size — `dialogWidth` keeps the
// dialog usable on a half-width window (e.g. 960px wide) by never exceeding the
// viewport minus a 16px gutter on each side.
export function dialogWidth(preferredPx: number): string {
  return `min(${preferredPx}px, calc(100vw - 32px))`;
}

/** Two-column forms (New/Edit work item, Update): wide enough for two equal
 *  columns of fields (D56), still capped to the window by dialogWidth. */
export const FORM_DIALOG_WIDTH_PX = 800;

/** The one-column link form: a little wider than a confirmation so long URLs and
 *  file paths stay readable. */
export const LINK_DIALOG_WIDTH_PX = 480;

/** The "?" keyboard shortcuts overlay: one short column of keys and actions. */
export const SHORTCUTS_DIALOG_WIDTH_PX = 480;

/** Single-purpose confirmations (Mark done, Cancel, Reopen, Delete, Remove link). */
export const CONFIRM_DIALOG_WIDTH_PX = 440;

/** Every dialog caps at this height with only its body scrolling; header and
 *  footer stay pinned (set in each dialog's own .scss). */
export const DIALOG_MAX_HEIGHT = '85vh';
