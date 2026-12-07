import path from 'path';
import type { NextConfig } from 'next';
import { readSiteCopy } from './lib/data-repository';

// The data repository's `site.yml` copy, checked once per build (see
// `lib/data-repository.ts`). Null without a data repository.
const siteCopy = readSiteCopy();

// STATIC_EXPORT=true builds plain files into `out/` for a static host
// (`next build` with `output: 'export'`; .github/workflows/deploy_cloudflare.yaml
// sets it). Every route of this template is rendered at build time, so the
// export holds the same pages as any other build. A route a site adds that
// needs a server at request time (middleware, cookies, a dynamic route
// without generateStaticParams, a POST handler, ...) fails the export build
// with Next's own message, so such a site cannot be deployed half-broken.
const staticExport = process.env.STATIC_EXPORT === 'true';

const nextConfig: NextConfig = {
  // `standalone` produces a self-contained server bundle for the Docker/k8s
  // runner (the Dockerfile sets STANDALONE_BUILD=true); `export` is the static
  // build above. On Vercel or a local `next start`, leave both unset.
  output:
    process.env.STANDALONE_BUILD === 'true' ? 'standalone' : staticExport ? 'export' : undefined,
  // A static host has no image optimizer: `next/image` then serves the
  // original file instead of failing the export.
  ...(staticExport ? { images: { unoptimized: true } } : {}),
  // This app lives in a pnpm/turbo monorepo; trace files from the repo root so
  // the standalone output bundles workspace files correctly.
  outputFileTracingRoot: path.join(__dirname, '../..'),
  poweredByHeader: false,
  trailingSlash: false,
  reactStrictMode: true,
  // Inlined at build time so client components read the same copy as the
  // server (`lib/site.ts`). Empty without a data repository.
  env: {
    WEB_TEMPLATE_SITE_COPY: siteCopy ? JSON.stringify(siteCopy) : ''
  }
};

export default nextConfig;
