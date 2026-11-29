import { siteConfig } from '@/lib/site.config';

/**
 * Home sections are optional: each one renders only when its list in
 * `site.config.ts` has entries, so a site without logos, testimonials,
 * plans or FAQs shows no empty heading for them.
 */

/** True when `/pricing` has something to show: plans or FAQs. */
export function hasPricingPage(): boolean {
  return Boolean(siteConfig.pricing?.plans?.length || siteConfig.faq?.items?.length);
}
