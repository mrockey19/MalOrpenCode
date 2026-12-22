/**
 * Where xterm.js would add an inline <style> element, the build has it make one of these
 * instead: the page's content-security policy blocks inline styles, so the CSS xterm.js writes
 * is applied through a constructed stylesheet, adopted while the element is in the document.
 */
export const XTERM_STYLE_TAG = 'malorpencode-xterm-style';

class XtermStyle extends HTMLElement {
  readonly sheet = new CSSStyleSheet();

  connectedCallback(): void {
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, this.sheet];
  }

  disconnectedCallback(): void {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== this.sheet);
  }
}

// xterm.js writes its CSS by setting textContent, as on a <style> element.
Object.defineProperty(XtermStyle.prototype, 'textContent', {
  get(this: XtermStyle): string {
    return [...this.sheet.cssRules].map((rule) => rule.cssText).join('\n');
  },
  set(this: XtermStyle, css: string | null) {
    this.sheet.replaceSync(css ?? '');
  },
});

if (!customElements.get(XTERM_STYLE_TAG)) customElements.define(XTERM_STYLE_TAG, XtermStyle);
