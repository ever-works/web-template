/**
 * Checks for link addresses the site's own code did not write: the data
 * repository's `site.yml` copy and Markdown, and `lib/site.config.ts` (which
 * Ever Works can generate). No imports, so `next.config.ts` (through
 * `lib/data-repository.ts`), the components and `node --test` all load it.
 *
 * `isScriptLink` and `isSafeUrl` are web-minimal-template's (its
 * `src/lib/data-repository.ts`), so both templates refuse the same links.
 * Tests: `lib/links.test.mts` (root: `pnpm test:scripts`).
 */

const SCRIPT_SCHEME = /^(javascript|vbscript|data)$/i;

/**
 * True for a `javascript:`, `vbscript:` or `data:` URL, read as a browser
 * reads it: spaces and control characters before it are dropped, and tabs
 * and line breaks inside it are removed (`java\tscript:` is `javascript:`).
 * React 19 blocks `javascript:` links only; every other scheme (`tel:`,
 * `sms:`, ...) works there. `vbscript:` and `data:` are refused as well: a
 * link the site did not write should not open a document the site did not
 * write either.
 */
export function isScriptLink(url: string): boolean {
  const cleaned = url.replace(/^[\x00-\x20]+/, '').replace(/[\t\n\r]/g, '');
  const scheme = /^([a-z][a-z\d+.-]*):/i.exec(cleaned);
  return scheme !== null && SCRIPT_SCHEME.test(scheme[1]);
}

const SAFE_PROTOCOL = /^(https?|ircs?|mailto|xmpp)$/i;

/**
 * True for a URL without a scheme (`/about`, `#faq`, `page?x=1:2`) or with
 * http(s), irc(s), mailto or xmpp: react-markdown's `defaultUrlTransform`
 * rule.
 */
export function isSafeUrl(url: string): boolean {
  const colon = url.indexOf(':');
  const questionMark = url.indexOf('?');
  const numberSign = url.indexOf('#');
  const slash = url.indexOf('/');
  return (
    colon === -1 ||
    (slash !== -1 && colon > slash) ||
    (questionMark !== -1 && colon > questionMark) ||
    (numberSign !== -1 && colon > numberSign) ||
    SAFE_PROTOCOL.test(url.slice(0, colon))
  );
}

/** A phone number to call or text. */
const PHONE_LINK = /^(tel|sms):/i;

/**
 * The `urlTransform` of the site's Markdown (posts and pages): a link or
 * image keeps its URL when it is relative, http(s), mailto, irc(s), xmpp
 * (react-markdown's default), `tel:` or `sms:`, and never when it is a
 * script link; any other URL becomes `""`, a link that goes nowhere.
 */
export function markdownUrl(url: string): string {
  if (isScriptLink(url)) return '';
  return isSafeUrl(url) || PHONE_LINK.test(url) ? url : '';
}
