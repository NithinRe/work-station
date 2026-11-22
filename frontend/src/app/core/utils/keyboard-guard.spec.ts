import { isTypingTarget } from './keyboard-guard';

function el(tag: string, opts: { contentEditable?: string } = {}): HTMLElement {
  const node = document.createElement(tag);
  if (opts.contentEditable) {
    // Set the attribute directly — jsdom's `.contentEditable` property setter
    // doesn't reliably reflect to the attribute, but a real browser's does, and
    // isTypingTarget() checks the attribute as a fallback for exactly this gap.
    node.setAttribute('contenteditable', opts.contentEditable);
  }
  return node;
}

describe('isTypingTarget', () => {
  it('treats input, textarea and select as typing targets', () => {
    expect(isTypingTarget(el('input'))).toBe(true);
    expect(isTypingTarget(el('textarea'))).toBe(true);
    expect(isTypingTarget(el('select'))).toBe(true);
  });

  it('treats a contenteditable element as a typing target', () => {
    expect(isTypingTarget(el('div', { contentEditable: 'true' }))).toBe(true);
  });

  it('does not treat a plain button or div as a typing target', () => {
    expect(isTypingTarget(el('button'))).toBe(false);
    expect(isTypingTarget(el('div'))).toBe(false);
  });

  it('treats a null or non-element target as safe to ignore (not typing)', () => {
    expect(isTypingTarget(null)).toBe(false);
  });
});
