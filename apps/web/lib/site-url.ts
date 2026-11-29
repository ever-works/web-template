/**
 * The site's public base URL, rendered into the metadata, `robots.txt` and the
 * sitemap at build time.
 *
 * `lib/site.config.ts` reads `SITE_URL` (a deploy sets it to the host it
 * serves); when it is set, that url stands. A Vercel build often has no
 * `SITE_URL`, and the declared url would then be the template's placeholder,
 * so there the project's production host (`VERCEL_PROJECT_PRODUCTION_URL`: its
 * shortest custom domain, else its `vercel.app` one) is used, else this
 * deployment's own host (`VERCEL_URL`). Anywhere else the declared url stands.
 * Vercel sets both without a scheme.
 */
export function resolveSiteUrl(
  declared: string,
  siteUrl: string | undefined,
  vercelProductionHost: string | undefined,
  vercelDeploymentHost: string | undefined
): string {
  if (siteUrl) return declared;
  const host = hostOf(vercelProductionHost) || hostOf(vercelDeploymentHost);
  return host ? `https://${host}` : declared;
}

/** `value` without a scheme or trailing slashes; '' when it is empty. */
function hostOf(value: string | undefined): string {
  return (value ?? '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
}
