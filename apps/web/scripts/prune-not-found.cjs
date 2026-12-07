// After a static export build (STATIC_EXPORT=true, the `postbuild` script):
// removes from out/ every route that rendered the 404 page at build time
// (`notFound()`: the `/pages` index of a site without page sections, the
// placeholder slug of lib/static-export.ts, `/_not-found`), so a static host
// answers 404 for those paths, as `next start` and the image do, instead of a
// 200 that shows the not-found page. The 404 page itself stays as
// out/404.html, which the host serves for every missing path.
//
// Next records the status of each prerendered route in
// .next/server/app/<route>.meta; a static export writes the route as
// out/<route>.html, out/<route>.txt (its RSC payload) and, next to them,
// out/<route>/__next.* (prefetch segments). Only those files go: a child
// route's own files under out/<route>/ stay.
//
// Without STATIC_EXPORT=true, or without the files it reads, it does nothing.
// It never fails the build: a site whose not-found routes stay in out/ still
// works, they only answer 200.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const PREFIX = '[static-export]';
/** Prefix of the prefetch segment files and folders Next writes beside a route. */
const SEGMENT_PREFIX = '__next.';

/**
 * Routes (`pages`, `pages/__no-entries`, `_not-found`; `/` separated) whose
 * prerender recorded status 404 under `serverAppDir` (.next/server/app).
 */
function notFoundRoutes(serverAppDir) {
  const routes = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && entry.name.endsWith('.meta')) {
        let meta;
        try {
          meta = JSON.parse(fs.readFileSync(full, 'utf8'));
        } catch {
          continue;
        }
        if (meta && meta.status === 404) {
          routes.push(
            path.relative(serverAppDir, full).slice(0, -'.meta'.length).split(path.sep).join('/')
          );
        }
      }
    }
  };
  walk(serverAppDir);
  return routes.sort();
}

/** `route` resolved under `outDir`, or null when it would leave it. */
function insideOut(outDir, route) {
  const target = path.resolve(outDir, ...route.split('/'));
  const rel = path.relative(outDir, target);
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? target : null;
}

/**
 * Removes the exported files of `route` from `outDir`: `<route>.html`,
 * `<route>.txt`, `<route>/index.html` and `<route>/index.txt` (a
 * `trailingSlash` export), and the `__next.*` entries of `<route>/`, which is
 * removed too once empty. Returns the removed paths, relative to `outDir`.
 */
function pruneRoute(outDir, route) {
  const base = insideOut(outDir, route);
  if (!base) return [];
  const removed = [];
  const remove = (target) => {
    if (!fs.existsSync(target)) return;
    fs.rmSync(target, { recursive: true, force: true });
    removed.push(path.relative(outDir, target).split(path.sep).join('/'));
  };
  remove(`${base}.html`);
  remove(`${base}.txt`);
  if (fs.existsSync(base) && fs.statSync(base).isDirectory()) {
    remove(path.join(base, 'index.html'));
    remove(path.join(base, 'index.txt'));
    for (const name of fs.readdirSync(base)) {
      if (name.startsWith(SEGMENT_PREFIX)) remove(path.join(base, name));
    }
    if (fs.readdirSync(base).length === 0) fs.rmdirSync(base);
  }
  return removed;
}

/**
 * Prunes every 404 route of the build in `appDir` (apps/web). Never touches
 * out/404.html. Returns the routes and the removed files.
 */
function pruneNotFound(appDir) {
  const outDir = path.join(appDir, 'out');
  const serverAppDir = path.join(appDir, '.next', 'server', 'app');
  if (!fs.existsSync(outDir) || !fs.existsSync(serverAppDir)) {
    return { routes: [], removed: [], skipped: true };
  }
  const routes = notFoundRoutes(serverAppDir).filter((route) => route !== '404');
  const removed = routes.flatMap((route) => pruneRoute(outDir, route));
  return { routes, removed, skipped: false };
}

module.exports = { notFoundRoutes, pruneRoute, pruneNotFound };

if (require.main === module) {
  if (process.env.STATIC_EXPORT === 'true') {
    try {
      const { routes, removed, skipped } = pruneNotFound(path.join(__dirname, '..'));
      if (skipped) {
        console.warn(`${PREFIX} no out/ or .next/server/app to read; nothing pruned`);
      } else {
        const list = routes.length > 0 ? routes.map((r) => `/${r}`).join(', ') : 'none';
        console.log(
          `${PREFIX} routes that render the 404 page: ${list}; removed ${removed.length} file(s) from out/`
        );
      }
    } catch (error) {
      console.warn(
        `${PREFIX} could not prune the 404 routes: ${error && error.message ? error.message : error}`
      );
    }
  }
}
