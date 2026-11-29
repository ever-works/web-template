import type { NavItem } from '@/lib/site.config';

/** Header links shown inline on wide screens; more pages go to the menu and the footer. */
export const MAX_HEADER_LINKS = 6;

/** Links that conventionally close a menu: page links are placed before them. */
const CLOSING_LINKS = new Set(['/about', '/contact']);

/**
 * `nav` with `pages` added: before a closing run of About / Contact links,
 * else at the end. A page already linked from `nav` is not added twice.
 * With `limit`, only as many pages as fit next to `nav` are added (`nav`
 * itself is never cut).
 */
export function withPageLinks(nav: NavItem[], pages: NavItem[], limit?: number): NavItem[] {
  const linked = new Set(nav.map((item) => item.href));
  let extra = pages.filter((page) => !linked.has(page.href));
  if (limit !== undefined) extra = extra.slice(0, Math.max(0, limit - nav.length));
  if (extra.length === 0) return nav;

  let at = nav.length;
  while (at > 0 && CLOSING_LINKS.has(nav[at - 1].href)) at--;
  return [...nav.slice(0, at), ...extra, ...nav.slice(at)];
}
