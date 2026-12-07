/**
 * Helpers for the static export build (`STATIC_EXPORT=true`, `output:
 * 'export'` in next.config.ts), which .github/workflows/deploy_cloudflare.yaml
 * publishes as plain files.
 */

/**
 * The one slug a `[slug]` route is given in a static export build that has
 * nothing to list. No post or page can have it (content slugs are file and
 * folder names; this one starts with `__`), so its page calls `notFound()`.
 */
export const STATIC_EXPORT_PLACEHOLDER_SLUG = '__no-entries';

/**
 * `generateStaticParams` result for a `[slug]` route.
 *
 * A static export refuses a dynamic route whose `generateStaticParams`
 * returns no params at all (Next reports it as "missing
 * generateStaticParams()"), and a site without blog posts (a landing page)
 * or without pages (the template itself, a blog) has exactly that. There the
 * route gets the placeholder slug instead, which renders the 404 page. Any
 * other build, or a list with entries, is returned as it is.
 */
export function staticSlugParams<T extends { slug: string }>(params: T[]): { slug: string }[] {
  if (params.length > 0 || process.env.STATIC_EXPORT !== 'true') return params;
  return [{ slug: STATIC_EXPORT_PLACEHOLDER_SLUG }];
}
