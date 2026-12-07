// Tests for prune-not-found.cjs: `node --test scripts/prune-not-found.test.cjs` (root: `pnpm test:scripts`).
'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { notFoundRoutes, pruneRoute, pruneNotFound } = require('./prune-not-found.cjs');

/** Writes `files` (relative path -> content) under a new temp folder; returns it. */
function tree(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'prune-not-found-'));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, ...rel.split('/'));
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
  return root;
}

/** Every file under `dir`, relative, `/` separated, sorted. */
function list(dir) {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else out.push(path.relative(dir, full).split(path.sep).join('/'));
    }
  };
  walk(dir);
  return out.sort();
}

const meta = (status) => JSON.stringify({ status, headers: {} });

/** A build as Next 16 writes it: /pages renders notFound(), /pages/a and /pages/__no-entries exist. */
function build() {
  return tree({
    '.next/server/app/index.meta': meta(undefined),
    '.next/server/app/about.meta': meta(200),
    '.next/server/app/pages.meta': meta(404),
    '.next/server/app/pages/a.meta': meta(200),
    '.next/server/app/pages/__no-entries.meta': meta(404),
    '.next/server/app/_not-found.meta': meta(404),
    '.next/server/app/broken.meta': '{not json',
    'out/404.html': '404',
    'out/index.html': 'home',
    'out/about.html': 'about',
    'out/about.txt': 'rsc',
    'out/about/__next._full.txt': 'seg',
    'out/_not-found.html': '404',
    'out/_not-found.txt': 'rsc',
    'out/_not-found/__next._full.txt': 'seg',
    'out/pages.html': '404',
    'out/pages.txt': 'rsc',
    'out/pages/__next._full.txt': 'seg',
    'out/pages/__next.pages/__PAGE__.txt': 'seg',
    'out/pages/a.html': 'page a',
    'out/pages/a.txt': 'rsc',
    'out/pages/a/__next._full.txt': 'seg',
    'out/pages/__no-entries.html': '404',
    'out/pages/__no-entries.txt': 'rsc',
    'out/pages/__no-entries/__next._full.txt': 'seg',
    'out/pages/__no-entries/__next.pages/$d$slug/__PAGE__.txt': 'seg'
  });
}

describe('notFoundRoutes', () => {
  it('lists the routes whose prerender recorded status 404, and skips unreadable meta files', () => {
    const root = build();
    assert.deepEqual(notFoundRoutes(path.join(root, '.next', 'server', 'app')), [
      '_not-found',
      'pages',
      'pages/__no-entries'
    ]);
  });
});

describe('pruneNotFound', () => {
  it("removes the 404 routes' files and keeps every other route, children included", () => {
    const root = build();
    const result = pruneNotFound(root);
    assert.equal(result.skipped, false);
    assert.deepEqual(list(path.join(root, 'out')), [
      '404.html',
      'about.html',
      'about.txt',
      'about/__next._full.txt',
      'index.html',
      'pages/a.html',
      'pages/a.txt',
      'pages/a/__next._full.txt'
    ]);
    // The emptied folders of the pruned routes go too; pages/ stays for its child.
    assert.equal(fs.existsSync(path.join(root, 'out', '_not-found')), false);
    assert.equal(fs.existsSync(path.join(root, 'out', 'pages', '__no-entries')), false);
    assert.ok(result.removed.includes('pages.html'));
    assert.ok(result.removed.includes('pages/__next.pages'));
  });

  it('does nothing without out/ or .next/server/app', () => {
    const root = tree({ 'out/index.html': 'home' });
    assert.deepEqual(pruneNotFound(root), { routes: [], removed: [], skipped: true });
    assert.deepEqual(list(path.join(root, 'out')), ['index.html']);
  });
});

describe('pruneRoute', () => {
  it('handles a trailingSlash export (route/index.html)', () => {
    const root = tree({
      'out/gone/index.html': '404',
      'out/gone/index.txt': 'rsc',
      'out/gone/__next._full.txt': 'seg',
      'out/gone/child.html': 'child'
    });
    const out = path.join(root, 'out');
    assert.deepEqual(pruneRoute(out, 'gone').sort(), [
      'gone/__next._full.txt',
      'gone/index.html',
      'gone/index.txt'
    ]);
    assert.deepEqual(list(out), ['gone/child.html']);
  });

  it('never leaves out/', () => {
    const root = tree({ 'out/index.html': 'home', 'secret.html': 'keep' });
    const out = path.join(root, 'out');
    assert.deepEqual(pruneRoute(out, '../secret'), []);
    assert.deepEqual(pruneRoute(out, ''), []);
    assert.equal(fs.existsSync(path.join(root, 'secret.html')), true);
  });
});
