import path from 'path';
import type { NextConfig } from 'next';
import { readSiteCopy } from './lib/data-repository';

// The data repository's `site.yml` copy, checked once per build (see
// `lib/data-repository.ts`). Null without a data repository.
const siteCopy = readSiteCopy();

const nextConfig: NextConfig = {
  // `standalone` produces a self-contained server bundle for the Docker/k8s
  // runner (the Dockerfile sets STANDALONE_BUILD=true). On Vercel or a local
  // `next start`, leave it undefined.
  output: process.env.STANDALONE_BUILD === 'true' ? 'standalone' : undefined,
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
