// Tests for links.ts: `node --test apps/web/lib/links.test.mts` (root: `pnpm test:scripts`).
// A browser reads a link with the WHATWG URL parser, so every case is also checked against
// Node's (`new URL`): `isScriptLink` must say yes exactly when the browser would open a
// javascript:, vbscript: or data: URL.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { defaultUrlTransform } from 'react-markdown';
import { isSafeUrl, isScriptLink, markdownUrl } from './links.ts';

const SCRIPT_PROTOCOLS = new Set(['javascript:', 'vbscript:', 'data:']);

/** What the browser opens: the WHATWG protocol of `url` on an https page; null when it is no URL. */
function browserProtocol(url: string): string | null {
  try {
    return new URL(url, 'https://example.com/pages/links').protocol;
  } catch {
    return null;
  }
}

function browserOpensScript(url: string): boolean {
  const protocol = browserProtocol(url);
  return protocol !== null && SCRIPT_PROTOCOLS.has(protocol);
}

/** Script links, as written and as a browser still reads them. */
const SCRIPT_LINKS = [
  'javascript:alert(1)',
  'JavaScript:alert(1)',
  'JAVASCRIPT:alert(1)',
  'vbscript:msgbox(1)',
  'VBScript:msgbox(1)',
  'data:text/html,<script>alert(1)</script>',
  'DATA:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
  'Data:image/svg+xml,<svg onload=alert(1)>',
  'data:,',
  // Leading spaces and C0 controls are dropped.
  ' javascript:alert(1)',
  '\x00javascript:alert(1)',
  '\x01 VBScript:msgbox(1)',
  '\x1f\x20\x0bdata:text/html,x',
  '\t\n\r javascript:alert(1)',
  // Tabs and line breaks inside the scheme are removed.
  'java\tscript:alert(1)',
  'java\nscript:alert(1)',
  'java\rscript:alert(1)',
  'j\ta\nv\ra\tscript:alert(1)',
  'javascript\t:alert(1)',
  'vb\tscr\nipt:msgbox(1)',
  'd\ta\rt\na:text/html,x',
  // All of it at once.
  '\x01 Ja\tVa\nScRiPt:alert(1)',
  '\x00\x01\x02 \tD\nA\rT\tA:text/html,x'
];

/** Links that are not script links: other schemes, and relative URLs. */
const OTHER_LINKS = [
  'tel:+15551234567',
  'TEL:+15551234567',
  'sms:+15551234567',
  'mailto:hi@example.com',
  'https://ever.works',
  'HTTPS://EVER.WORKS/x',
  'http://example.com/javascript:alert(1)',
  '/about',
  '/#features',
  '#faq',
  'pages/links',
  '../x',
  '?q=javascript:alert(1)',
  'page?x=1:2',
  '',
  '/javascript:alert(1)',
  './data:text/html,x',
  '\x00/javascript:alert(1)',
  // Not the scheme a browser reads.
  'javascriptx:alert(1)',
  'xjavascript:alert(1)',
  'java script:alert(1)',
  'java\u00a0script:alert(1)',
  '\u200bjavascript:alert(1)',
  '\u00a0javascript:alert(1)',
  'java\x0bscript:alert(1)',
  'javascript',
  'data',
  'vbscript-x:1',
  'data2:text/html,x',
  'file:///etc/passwd',
  'blob:https://example.com/x',
  'ms-msdt:/id'
];

describe('isScriptLink', () => {
  for (const url of SCRIPT_LINKS) {
    it(`refuses ${JSON.stringify(url)}`, () => {
      assert.equal(browserOpensScript(url), true, 'the browser opens it as a script link');
      assert.equal(isScriptLink(url), true);
    });
  }
  for (const url of OTHER_LINKS) {
    it(`keeps ${JSON.stringify(url)}`, () => {
      assert.equal(browserOpensScript(url), false, 'the browser does not open it as a script link');
      assert.equal(isScriptLink(url), false);
    });
  }

  it('agrees with the WHATWG URL parser on 50,000 generated links', () => {
    // A seeded generator (mulberry32), so a failure is reproducible: leading
    // junk, a scheme in mixed case with tabs and line breaks put in, and a rest.
    let seed = 0x5eed;
    const random = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const pick = <T,>(items: readonly T[]): T => items[Math.floor(random() * items.length)];
    const JUNK = [
      '\x00',
      '\x01',
      '\x08',
      '\t',
      '\n',
      '\x0b',
      '\x0c',
      '\r',
      '\x1f',
      ' ',
      '\x7f',
      '\u00a0',
      '\u200b',
      '\ufeff',
      '/',
      '.',
      '+'
    ];
    const SCHEMES = [
      'javascript',
      'vbscript',
      'data',
      'tel',
      'sms',
      'mailto',
      'https',
      'jav',
      'datas',
      'x-data',
      'java2script'
    ];
    const INSIDE = ['\t', '\n', '\r', ' ', '\x00', '\x0b', '\u00a0', '-', '+', '.', '1'];
    const AFTER = [':', ':', ':', ' :', '\t:', '%3a', '/', '#:', '?:', ''];
    for (let n = 0; n < 50_000; n++) {
      let url = '';
      const lead = Math.floor(random() * 4);
      for (let i = 0; i < lead; i++) url += pick(JUNK);
      for (const char of pick(SCHEMES)) {
        url += random() < 0.5 ? char.toUpperCase() : char;
        if (random() < 0.15) url += pick(INSIDE);
      }
      url += pick(AFTER) + pick(['alert(1)', 'text/html,x', '//host/x', '', '+1555']);
      assert.equal(isScriptLink(url), browserOpensScript(url), JSON.stringify(url));
    }
  });
});

describe('isSafeUrl', () => {
  it('is react-markdown defaultUrlTransform rule', () => {
    for (const url of [...SCRIPT_LINKS, ...OTHER_LINKS, 'irc://x', 'ircs://x', 'xmpp:a@b']) {
      assert.equal(isSafeUrl(url), defaultUrlTransform(url) === url, JSON.stringify(url));
    }
  });
});

describe('markdownUrl', () => {
  for (const url of SCRIPT_LINKS) {
    it(`empties ${JSON.stringify(url)}`, () => assert.equal(markdownUrl(url), ''));
  }

  for (const url of [
    'tel:+15551234567',
    'TEL:+15551234567',
    'sms:+15551234567',
    'mailto:hi@example.com',
    'https://ever.works',
    'http://example.com/x',
    'irc://irc.example.com/x',
    'xmpp:a@example.com',
    '/about',
    '#faq',
    'pages/links',
    'page?x=1:2',
    '/javascript:alert(1)'
  ]) {
    it(`keeps ${JSON.stringify(url)}`, () => assert.equal(markdownUrl(url), url));
  }

  // react-markdown's default list stays in force for every other scheme.
  for (const url of [
    'file:///etc/passwd',
    'blob:https://example.com/x',
    'ms-msdt:/id',
    'java script:alert(1)'
  ]) {
    it(`empties ${JSON.stringify(url)} (not on the list)`, () =>
      assert.equal(markdownUrl(url), ''));
  }
});
