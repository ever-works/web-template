/**
 * The site's public base URL, rendered into the metadata, `robots.txt` and the
 * sitemap at build time.
 *
 * `lib/site.config.ts` reads `SITE_URL` (a deploy sets it to the host it
 * serves); when it is set, that url stands. A url written into
 * `lib/site.config.ts` by hand stands too. Only when the declared url is still
 * a template placeholder (`https://acme.com` in this template,
 * `https://example.com` in a site whose copy Ever Works generated) and the
 * build runs on Vercel, it becomes the Vercel host:
 *   - a production deployment (`VERCEL_ENV=production`): the project's
 *     production host (`VERCEL_PROJECT_PRODUCTION_URL`: its shortest custom
 *     domain, else its `vercel.app` one), else the deployment's own host;
 *   - a preview deployment (`VERCEL_ENV=preview`, custom environments too):
 *     the deployment's own host (`VERCEL_URL`), so a preview never names the
 *     production host (as the Kubernetes images: only production gets it).
 * Any other `VERCEL_ENV` (`development` in `vercel dev`) or none: the declared
 * url. Vercel sets these system variables (without a scheme) when the project
 * exposes them, its default. To pin another host (say `www.` when the shortest
 * custom domain is the apex), set `SITE_URL` in the Vercel project.
 */
export interface SiteUrlEnv {
  siteUrl?: string;
  vercelEnv?: string;
  vercelProductionHost?: string;
  vercelDeploymentHost?: string;
}

/**
 * Hosts of the template's placeholder urls: this template's `site.config.ts`
 * default, and the fallback url Ever Works writes into a generated
 * `site.config.ts` (its `WEB_TEMPLATE_FALLBACK_URL`). Keep both in step.
 */
const PLACEHOLDER_HOSTS = new Set(['acme.com', 'example.com']);

export function resolveSiteUrl(declared: string, env: SiteUrlEnv): string {
  if (env.siteUrl || !isPlaceholder(declared)) return declared;
  const deployment = hostOf(env.vercelDeploymentHost);
  let host = '';
  if (env.vercelEnv === 'production') host = hostOf(env.vercelProductionHost) || deployment;
  else if (env.vercelEnv === 'preview') host = deployment;
  return host ? `https://${host}` : declared;
}

function isPlaceholder(url: string): boolean {
  try {
    return PLACEHOLDER_HOSTS.has(new URL(url).hostname.toLowerCase());
  } catch {
    return false;
  }
}

/** `value` without a scheme or trailing slashes; '' when it is empty. */
function hostOf(value: string | undefined): string {
  return (value ?? '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
}
