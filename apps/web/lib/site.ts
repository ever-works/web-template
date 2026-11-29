import { siteConfig as committedSiteConfig, type SiteConfig } from './site.config';
import type { SiteCopyOverlay } from './data-repository';
import { resolveSiteUrl } from './site-url';

/**
 * The site's copy as the pages render it: `lib/site.config.ts`, with the
 * data repository's `site.yml` laid over it when the build has one
 * (`DATA_REPOSITORY`, see `lib/data-repository.ts`).
 *
 * `next.config.ts` reads and checks `site.yml` once per build and inlines
 * the result as `WEB_TEMPLATE_SITE_COPY`, so client components (the header,
 * the FAQ) get the same copy as the server without reading files. Without a
 * data repository the value is empty and this is `lib/site.config.ts` as is.
 *
 * `url` is `lib/site.config.ts`'s, except on a Vercel build without
 * `SITE_URL` whose declared url is the template's placeholder: there it is the
 * Vercel host (`lib/site-url.ts`). Only the server renders it (metadata,
 * `robots.txt`, sitemap); in the browser these variables are unset, so a
 * client component would see the declared url: never render `url` there. It
 * is applied here, not in `lib/site.config.ts`, because that file's
 * `siteConfig` literal is rewritten as a whole when Ever Works generates the
 * site's copy.
 */
function withDataRepositoryCopy(config: SiteConfig, inlined: string | undefined): SiteConfig {
  if (!inlined) return config;
  const { copy, remove } = JSON.parse(inlined) as SiteCopyOverlay;
  const merged: SiteConfig = { ...config, ...copy, url: config.url };
  for (const key of remove) delete merged[key];
  return merged;
}

function withPublicUrl(config: SiteConfig): SiteConfig {
  const url = resolveSiteUrl(config.url, {
    siteUrl: process.env.SITE_URL,
    vercelEnv: process.env.VERCEL_ENV,
    vercelProductionHost: process.env.VERCEL_PROJECT_PRODUCTION_URL,
    vercelDeploymentHost: process.env.VERCEL_URL
  });
  return url === config.url ? config : { ...config, url };
}

export const siteConfig: SiteConfig = withPublicUrl(
  withDataRepositoryCopy(committedSiteConfig, process.env.WEB_TEMPLATE_SITE_COPY)
);
