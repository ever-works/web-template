import { siteConfig } from '@/lib/site';
import { isScriptLink } from '@/lib/links';

/**
 * Home sections are optional: each one renders only when its list in
 * `site.config.ts` has entries, so a site without logos, testimonials,
 * plans or FAQs shows no empty heading for them. Links to a hidden section
 * (or to `/pricing` when it has nothing to show) are dropped from the
 * header, the footer and the hero, so no link leads to a missing anchor.
 * So are `javascript:`, `vbscript:` and `data:` links (`isScriptLink`).
 */

/** True when `/pricing` has something to show: plans or FAQs. */
export function hasPricingPage(): boolean {
  return Boolean(siteConfig.pricing?.plans?.length || siteConfig.faq?.items?.length);
}

/** Links that point at an optional section, and whether that section is shown. */
const SECTION_LINKS: Record<string, () => boolean> = {
  '/pricing': hasPricingPage,
  '/#features': () => Boolean(siteConfig.features?.items?.length),
  '/#how-it-works': () => Boolean(siteConfig.steps?.items?.length),
  '/#pricing': () => Boolean(siteConfig.pricing?.plans?.length),
  '/#faq': () => Boolean(siteConfig.faq?.items?.length)
};

/** False for a link to an optional section that is not shown, and for a script link. */
export function isLiveHref(href: string): boolean {
  if (isScriptLink(href)) return false;
  const key = href.startsWith('#') ? `/${href}` : href;
  return SECTION_LINKS[key]?.() ?? true;
}

/** `links` without the ones that point at a hidden section or are script links. */
export function liveLinks<T extends { href: string }>(links: readonly T[]): T[] {
  return links.filter((link) => isLiveHref(link.href));
}
