# syntax=docker/dockerfile:1.7
# Multi-stage Dockerfile for the Ever Works general-purpose website template
# (Next.js + pnpm/turbo monorepo). Produces a self-contained standalone
# Node server suitable for Kubernetes deployment via the `@ever-works/k8s-plugin`
# (Service targetPort 3000).
#
#   - `pruner`    → `turbo prune @ever-works/web` to isolate the app + its deps.
#   - `installer` → `pnpm install --frozen-lockfile` then `next build` (standalone),
#                   reading the data repository when DATA_REPOSITORY is set.
#   - `runner`    → minimal node image running the standalone server on :3000.

ARG NODE_VERSION=26.12.1-alpine
ARG PNPM_VERSION=10.31.0
ARG TURBO_VERSION=2.9.14

# ---- base ------------------------------------------------------------------

FROM node:${NODE_VERSION} AS base
# Node 25+ no longer ships corepack (on node:26-alpine a bare `corepack enable` exits 127),
# so install it from npm first.
RUN npm install -g corepack@0.36.0 && \
    corepack enable && \
    corepack prepare pnpm@${PNPM_VERSION} --activate && \
    npm install -g turbo@${TURBO_VERSION}

ENV CI=true
ENV NEXT_TELEMETRY_DISABLED=1

# ---- pruner ----------------------------------------------------------------

FROM base AS pruner
WORKDIR /app
COPY . .
RUN turbo prune @ever-works/web --docker

# ---- installer / builder ---------------------------------------------------

FROM base AS installer
WORKDIR /app

ENV NODE_ENV=build
ENV STANDALONE_BUILD=true
ENV NODE_OPTIONS="--max-old-space-size=4096"

RUN apk add --no-cache git libc6-compat python3 make g++ pkgconfig

COPY --from=pruner /app/out/json/ .
COPY --from=pruner /app/out/pnpm-lock.yaml ./pnpm-lock.yaml

# Prefer the internal Verdaccio npm cache when the VERDACCIO_REGISTRY build-arg
# is set (anonymous, in-cluster); empty (e.g. a fork) falls back to public npm.
# The pnpm-lock rewrite is best-effort (integrity hashes still verify).
ARG VERDACCIO_REGISTRY=""
RUN if [ -n "$VERDACCIO_REGISTRY" ]; then \
        echo "registry=${VERDACCIO_REGISTRY}" >> /app/.npmrc && \
        { sed -i "s|https://registry.npmjs.org|${VERDACCIO_REGISTRY%/}|g" /app/pnpm-lock.yaml 2>/dev/null || true; }; \
    fi

RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

COPY --from=pruner /app/out/full/ .

# The site's data repository, read at build time (apps/web/scripts/clone.cjs):
# an https clone URL or owner/repo. Empty = the committed content. It is a
# build-arg, so it must never carry a token.
ARG DATA_REPOSITORY=""
ENV DATA_REPOSITORY=${DATA_REPOSITORY}
# The data repository's current commit, if the builder knows it. Docker cannot
# see a change in the data repository itself, so without this a builder with a
# layer cache can reuse an earlier build of this step and ship old content;
# pass it (or build with --no-cache-filter installer) when the data changes.
# The workflows in .github/workflows compute it (.github/scripts/data-repository-ref.sh).
#
# When it names a commit (the builder could read the repository), a build that
# then cannot fetch the repository FAILS instead of falling back to the
# committed content: a failed step is never cached, so no cache entry under a
# data commit ever holds a build without that data. Any other value (empty,
# `unresolved-...`) keeps the fallback.
ARG DATA_REPOSITORY_REF=""
# "true": also fail when the data repository is set but could not be fetched
# and the builder could not read it either (the committed content is then only
# a placeholder, not the site).
ARG DATA_REPOSITORY_REQUIRED=""
# The site's public base URL (canonical URLs, Open Graph, sitemap.xml,
# robots.txt). Every page is rendered at build time, so it is a build-arg:
# setting SITE_URL on the running container changes nothing. Empty = the
# committed default in lib/site.config.ts.
ARG SITE_URL=""

# The read token for a private data repository: GH_TOKEN, and, when Ever Works
# runs the site git-token broker, its URL + this site's secret. BuildKit
# secrets: never in a layer, the image history or a build record. The data
# checkout (.content/) is removed in the same step, so no layer keeps it: the
# image only needs the pages built from it.
RUN --mount=type=secret,id=gh_token \
    --mount=type=secret,id=site_git_token_url \
    --mount=type=secret,id=site_git_token_secret \
    sh -c 'if [ -s /run/secrets/gh_token ]; then export GH_TOKEN=$(cat /run/secrets/gh_token); fi; \
           if [ -s /run/secrets/site_git_token_url ]; then export EVER_WORKS_SITE_GIT_TOKEN_URL=$(cat /run/secrets/site_git_token_url); fi; \
           if [ -s /run/secrets/site_git_token_secret ]; then export EVER_WORKS_SITE_GIT_TOKEN_SECRET=$(cat /run/secrets/site_git_token_secret); fi; \
           pnpm exec turbo build --filter=@ever-works/web...; status=$?; \
           if [ "$status" -eq 0 ] && [ -n "$(printf %s "$DATA_REPOSITORY" | tr -d "[:space:]")" ] && [ ! -f apps/web/.content/.git/web-template-source.json ]; then \
             case "$DATA_REPOSITORY_REF" in \
               ""|unresolved-*) case "$DATA_REPOSITORY_REQUIRED" in true|TRUE|True|1) \
                   echo "[data-repository] DATA_REPOSITORY_REQUIRED is true and the data repository could not be fetched: failing the build." >&2; status=1 ;; esac ;; \
               *) echo "[data-repository] DATA_REPOSITORY_REF names a commit, but the build could not fetch the data repository: failing rather than caching a build without it." >&2; status=1 ;; \
             esac; \
           fi; \
           rm -rf apps/web/.content apps/web/.content.tmp-* apps/web/.next/standalone/apps/web/.content; \
           exit $status'

# ---- runner ----------------------------------------------------------------

FROM node:${NODE_VERSION} AS runner
WORKDIR /app

ARG GITHUB_REPOSITORY=""
ARG GITHUB_SHA=""
LABEL org.opencontainers.image.source="https://github.com/${GITHUB_REPOSITORY}"
LABEL org.opencontainers.image.revision="${GITHUB_SHA}"
LABEL org.opencontainers.image.title="${GITHUB_REPOSITORY}"

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN apk add --no-cache libc6-compat && \
    mkdir -p /app/apps/web/.next/cache && \
    chown -R node:node /app

COPY --from=installer --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=installer --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=installer --chown=node:node /app/apps/web/public ./apps/web/public

VOLUME /app/apps/web/.next/cache
USER node
WORKDIR /app/apps/web
EXPOSE 3000
CMD ["node", "server.js"]
