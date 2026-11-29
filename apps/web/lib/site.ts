import { siteConfig as committedSiteConfig, type SiteConfig } from './site.config';
import type { SiteCopyOverlay } from './data-repository';

/**
 * The site's copy as the pages render it: `lib/site.config.ts`, with the
 * data repository's `site.yml` laid over it when the build has one
 * (`DATA_REPOSITORY`, see `lib/data-repository.ts`).
 *
 * `next.config.ts` reads and checks `site.yml` once per build and inlines
 * the result as `WEB_TEMPLATE_SITE_COPY`, so client components (the header,
 * the FAQ) get the same copy as the server without reading files. Without a
 * data repository the value is empty and this is `lib/site.config.ts` as is.
 */
function withDataRepositoryCopy(config: SiteConfig, inlined: string | undefined): SiteConfig {
  if (!inlined) return config;
  const { copy, remove } = JSON.parse(inlined) as SiteCopyOverlay;
  const merged: SiteConfig = { ...config, ...copy, url: config.url };
  for (const key of remove) delete merged[key];
  return merged;
}

export const siteConfig: SiteConfig = withDataRepositoryCopy(
  committedSiteConfig,
  process.env.WEB_TEMPLATE_SITE_COPY
);
