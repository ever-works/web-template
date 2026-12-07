# Cloudflare deploy (static export on Workers Static Assets)

> Workflow: `.github/workflows/deploy_cloudflare.yaml` (also called by `deploy_prod.yaml` when `DEPLOY_PROVIDER` is
> `cloudflare`). Route fallback: `.github/scripts/cloudflare-route.mts`. Static export: `apps/web/next.config.ts`
> (`STATIC_EXPORT=true`), `apps/web/lib/static-export.ts`, `apps/web/scripts/prune-not-found.cjs`. Tests:
> `pnpm test:scripts`; type check of the route script: `pnpm typecheck:scripts`. Ported from
> `ever-works/directory-web-minimal-template` (`.specify/features/cloudflare-deploy.md` there).

## Goal

The Ever Works `cloudflare` deploy provider publishes a site as one Cloudflare Worker with static assets, reachable
at its own hostname (e.g. `crm.ever.works`), and the deploy keeps working however many sites share a zone. The
provider builds nothing itself: it pushes the secrets below and dispatches `deploy_cloudflare.yaml`, then polls
Cloudflare until the Worker serves the hostname.

## Why a static export

Every route of this template is rendered at build time, so the site is a set of files:

| Route                                                    | Rendered                                                                          |
| -------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `/`, `/about`, `/pricing`, `/contact`, `/blog`, `/pages` | at build time (no request data)                                                   |
| `/blog/[slug]`, `/pages/[slug]`                          | at build time, `generateStaticParams` + `dynamicParams = false`                   |
| `/robots.txt`, `/sitemap.xml`, `/icon.svg`               | at build time                                                                     |
| `/api/health`                                            | `force-static` GET (the Kubernetes probe); exported as a static `{"status":"ok"}` |

There is no middleware, no server action, no request-time API (`cookies()`, `headers()`, `searchParams`), no
`revalidate`, no `next/image`, and the contact form is client-only. The data repository is read at build time
only, by every build of this template. So `next build` with `output: 'export'` loses nothing a site needs, and an
assets-only Worker serves it without running any code (not billed per request). OpenNext (a Next.js server on
Workers) would add a Worker that runs on every request, a larger bundle and a compatibility surface, for no route
that needs it. A route a site adds later that does need a server (middleware, cookies, a dynamic route without
`generateStaticParams`, a POST handler, rewrites, redirects or headers in `next.config.ts`) fails the export build
with Next's own message, so such a site cannot be published half-broken on Cloudflare; it can still deploy to
Vercel or Kubernetes.

What the export needs, and changes in no other build (Vercel, the image, `next start`):

- `STATIC_EXPORT=true` sets `output: 'export'` in `next.config.ts` (`STANDALONE_BUILD=true` still wins) and
  `images.unoptimized` (a static host has no image optimizer; `next/image` then serves the original file).
  `turbo.json` passes `STATIC_EXPORT` to the build.
- `robots.ts` and `sitemap.ts` say `dynamic = 'force-static'`: they already were static, the export requires it.
- A static export refuses a `[slug]` route whose `generateStaticParams` returns nothing ("missing
  generateStaticParams()"), which every site without posts (landing page, website, knowledge base) or without pages
  (the template itself, a blog) has. There the route gets one placeholder slug, `__no-entries`, that matches no
  content and renders the 404 page (`lib/static-export.ts`). Other builds return the list as it is.
- `next start` answers a route that rendered the 404 page at build time with status 404; a static file would answer 200. The `postbuild` script `scripts/prune-not-found.cjs` therefore removes from `out/` every route whose
  prerender recorded status 404 (`.next/server/app/<route>.meta`): the `/pages` index of a site without page
  sections, the placeholder, `/_not-found`. The Worker then serves `out/404.html` with status 404 for them, as for
  any missing path. It only removes `<route>.html`, `<route>.txt` and `<route>/__next.*`, never a child route. It
  never fails a build itself (`.meta` is Next's internal format); the deploy workflow refuses an `out/` that still
  holds `_not-found.html` or a placeholder page, so a change in that format stops the deploy instead of serving
  those pages with status 200.

`out/` (no data repository) holds `index.html`, `about.html`, `pricing.html`, `contact.html`, `blog.html`,
`blog/<slug>.html`, `404.html`, `robots.txt`, `sitemap.xml`, `icon.svg`, `api/health`, one `.txt` RSC payload per
page plus its `<page>/__next.*.txt` prefetch segments (client-side navigation), `_next/static/**` (content-hashed
JS/CSS) and whatever `public/` holds.

## The workflow

1. **Check deploy configuration**: production only (a site has one Worker); `commit_sha` must be a full commit id;
   the four Cloudflare secrets must be there; the Worker name is lowercase letters, digits and hyphens; the
   hostname is a lowercase hostname (it becomes the site's URL in every page). This step sees whether a token
   exists, not the token.
2. **Checkout** of `commit_sha`, else the dispatched branch. With `commit_sha` (a rollback), the tree must have
   `.github/scripts/cloudflare-route.mts` and `STATIC_EXPORT` in `apps/web/next.config.ts`, or the deploy stops.
3. **Install** with the optional npm cache, as `deploy_vercel.yaml` (only when it answers; the checkout's
   `.npmrc` is restored afterwards).
4. **Build** `pnpm run build:web` with `STATIC_EXPORT=true`, `SITE_URL=https://<CLOUDFLARE_HOSTNAME>`,
   `DATA_REPOSITORY` from `vars.DATA_REPOSITORY_URL` and the read token (`GH_TOKEN`, or the broker pair
   `EVER_WORKS_SITE_GIT_TOKEN_URL` / `_SECRET`). `scripts/clone.cjs` never fails the build: when the data
   repository is set but could not be fetched (no completion marker in `.content/.git`), the step warns and
   publishes the committed content, or fails when `vars.DATA_REPOSITORY_REQUIRED` is `true` (as the image build).
5. **Write Cloudflare config** in `apps/web`: `out/index.html` must exist; `out/` must hold no `.git` or
   `.content` folder and no page the 404 pruning should have removed (`_not-found.html`, `__no-entries`); a
   warning above 20,000 files; `out/_headers` (unless the site ships one in `public/`) with
   `Cache-Control: public, max-age=31536000, immutable` for `/_next/static/*`, `Content-Type: application/json`
   for `/api/health` (a file without an extension gets no content type) and `nosniff` +
   `strict-origin-when-cross-origin` for everything; then `wrangler.deploy.json`:

   ```json
   {
     "name": "<CLOUDFLARE_WORKER_NAME>",
     "compatibility_date": "2026-11-01",
     "assets": {
       "directory": "./out",
       "not_found_handling": "404-page",
       "html_handling": "auto-trailing-slash"
     },
     "routes": [{ "pattern": "<CLOUDFLARE_HOSTNAME>", "custom_domain": true }],
     "workers_dev": false,
     "observability": { "enabled": false }
   }
   ```

   `auto-trailing-slash` serves `/about` from `about.html` (the export's `trailingSlash: false` layout);
   `404-page` serves `404.html` with status 404 for every missing path. One difference from `next start`: `/404`
   itself is a file of the export, so it answers 200 with the 404 page (`next start` answers 404).

6. **Deploy** with `npx --yes wrangler@4 deploy --config wrangler.deploy.json`, with the custom-domain / route
   logic below. Runs share one concurrency group (`cloudflare-production`), whatever branch they were dispatched
   on or called from: they all deploy the same Worker, and the newest run wins.
7. **Check the live site**: `https://<hostname>/` should answer 200 within three minutes (a warning otherwise; the
   platform keeps polling).
8. **Remove the data checkout** (`apps/web/.content`), always, so a self-hosted runner keeps no data repository
   files.

### Secrets, variables and inputs

| Name                                                                               | Kind      |                                                                                                |
| ---------------------------------------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------- |
| `CLOUDFLARE_TOKEN` (else `DEPLOY_TOKEN`)                                           | secret    | API token: Account → Workers Scripts: Edit; Zone → Workers Routes: Edit, DNS: Edit, Zone: Read |
| `CLOUDFLARE_ACCOUNT_ID`                                                            | secret    | the account that owns the Worker                                                               |
| `CLOUDFLARE_WORKER_NAME`                                                           | secret    | the Worker, e.g. `ew-crm`                                                                      |
| `CLOUDFLARE_HOSTNAME`                                                              | secret    | the site's hostname, e.g. `crm.ever.works`; also its `SITE_URL`                                |
| `DATA_REPOSITORY_URL`                                                              | variable  | the data repository's https clone URL; unset = the committed content                           |
| `GH_TOKEN`, `EVER_WORKS_SITE_GIT_TOKEN_URL`, `EVER_WORKS_SITE_GIT_TOKEN_SECRET`    | secrets   | read access to a private data repository                                                       |
| `DATA_REPOSITORY_REQUIRED`                                                         | variable  | `true`: a failed data fetch fails the deploy                                                   |
| `CLOUDFLARE_DEPLOY_RUNNER`                                                         | variable  | runner label (default `ubuntu-latest`)                                                         |
| `CLOUDFLARE_ROUTE_MODE`, `CLOUDFLARE_ZONE_NAME`, `CLOUDFLARE_ROUTE_ADOPT_EXISTING` | variables | see below                                                                                      |
| `environment`                                                                      | input     | `production` only                                                                              |
| `commit_sha`                                                                       | input     | a full commit id to deploy instead of the branch head                                          |
| `pr_number`                                                                        | input     | logged only                                                                                    |

Ever Works pushes the four `CLOUDFLARE_*` secrets, `DEPLOY_TOKEN`, `DATA_REPOSITORY_URL` (for `web` sites),
`GH_TOKEN` and the broker pair before it dispatches (`environment`, plus `commit_sha` / `pr_number` when it has
them: GitHub refuses a dispatch whose inputs the workflow does not declare). The `DATA_REPOSITORY` secret (the
bare repository name the classic template reads) is not used.

### Secret handling

No secret is a command-line argument (readable by every process on a shared runner): wrangler and the route script
read `CLOUDFLARE_API_TOKEN` from the deploy step's environment, the build reads `GH_TOKEN` and the broker pair from
its own, and the live-site check gives curl the URL on stdin. Only the build step gets the data-repository token
(the build runs site code); only the deploy step gets the Cloudflare token. Both steps run in one job, so this keeps
each token out of the other step's processes, not out of reach of code that ran earlier in the job: the build runs
this repository's own code, trusted as much as the workflow. The account id, Worker name and hostname are
identifiers, given to the whole job.

`commit_sha` is checked for its form only, as in `deploy_vercel.yaml` and `deploy_k8s.yaml`: GitHub lets only
users with write access dispatch the workflow, and they can run any workflow code with these secrets from a branch
anyway. Tying it to the dispatched branch's history would also refuse a rollback to a commit that a force-push
removed from the branch.

## How a hostname is attached

Cloudflare offers two ways to put a Worker on a hostname
([limits](https://developers.cloudflare.com/workers/platform/limits/#routes-and-domains)):

|                | Workers Custom Domain             | Workers route `<host>/*`                   |
| -------------- | --------------------------------- | ------------------------------------------ |
| Per-zone limit | **100**                           | 1,000                                      |
| DNS record     | created and managed by Cloudflare | must already exist and be proxied          |
| Certificate    | its own edge certificate          | the zone's (Universal SSL covers `*.zone`) |

The workflow prefers the custom domain, which needs no DNS work. Once a zone holds 100 of them, Cloudflare refuses
the next one (wrangler: "You have exceeded the limit of 100 Workers custom domains on zone …", API error `100122`),
and the workflow falls back to a route. The repository variable `CLOUDFLARE_ROUTE_MODE` picks the strategy:

- **`auto`** (default)
  1. If an earlier deploy attached this hostname as a route, deploy it as a route again (step 3).
  2. Otherwise deploy with `routes: [{ pattern: <host>, custom_domain: true }]`. Success ends here. Any failure
     other than the custom-domain limit fails the job.
  3. On the limit error, emit a `::warning::`, make sure the hostname has a proxied DNS record, rewrite the wrangler
     config to `routes: [{ pattern: "<host>/*", zone_id }]` and deploy again.
- **`custom_domain`**: step 2 only.
- **`route`**: step 3 only, for a hostname that has no custom domain yet. Custom Domains take precedence over
  routes, so forcing `route` on a hostname that already has a custom domain changes nothing until that custom
  domain is removed in Cloudflare.

`CLOUDFLARE_ZONE_NAME` (optional variable) names the zone when it is not a parent domain of the hostname that the
token can read.

### DNS record rules (`cloudflare-route.mts ensure`)

- Zone lookup: `GET /zones?name=<candidate>&account.id=<CLOUDFLARE_ACCOUNT_ID>` for the hostname and each parent
  domain down to two labels, longest first; or only `CLOUDFLARE_ZONE_NAME`.
- Only A, AAAA and CNAME records named exactly like the hostname count.
- No record: create `AAAA <host> 100::`, proxied, TTL auto, comment `ever-works directory worker route: <worker>`.
  `100::` is the discard prefix Cloudflare documents for hostnames served only by Workers. The comment is the
  minimal template's, word for word, so a Work that switches between the two templates keeps its route.
- No record, but the zone has a **proxied wildcard** `*.<parent>` for the hostname's direct parent: create nothing.
  The wildcard already sends the hostname through Cloudflare, so the route receives its traffic (a zone's records
  are limited: 200 on Cloudflare Free). Only the direct parent counts, because Universal SSL covers one level; a
  DNS-only wildcard does not count. Later deploys recognise the route from the zone's Workers routes (`<host>/*`
  for this Worker), since no marker record exists (`has-route`).
- The record this script created for the same Worker (same comment, worker name included) is reused.
- **Any other record stops the deploy** with an error that lists it. A route intercepts every proxied request for
  `<host>/*`, so reusing another record would silently take over whatever it serves: another site behind a proxied
  CNAME, another Worker's route (marker with another worker name), or a custom domain (Cloudflare shows those as a
  proxied `AAAA 100::` with no comment). The workflow never edits or deletes a record.
- `CLOUDFLARE_ROUTE_ADOPT_EXISTING=true` (repository variable) reuses an existing proxied record anyway, for a
  placeholder the zone owner made for this Worker. Unproxied records still stop the deploy.
- If `has-route` cannot read the zone, it answers "no" and the custom domain is tried first.

The script is TypeScript that Node runs as is (type stripping, Node 22.18 or later; the workflow uses `.nvmrc`), so
the deploy needs no extra dependency.

## Not in scope

- Preview or staging deploys: one Worker per site, production only.
- Custom domains added from the Work's Domains panel: `wrangler deploy` replaces the Worker's custom domains with
  the configured one, so such a domain lasts until the next deploy (as on the minimal template).
- Moving existing custom-domain hostnames to routes, removing a route-mode hostname (delete its route and the DNS
  record with the marker comment, then deploy with `CLOUDFLARE_ROUTE_MODE=custom_domain`), wildcard records or one
  dispatcher Worker for many hostnames.
- An MCP endpoint: the minimal template's Worker also runs `/mcp`; this template has no agent API.

## Acceptance

- `pnpm test:scripts`: the route script's cases (limit-error match on the real wrangler 4 output, zone lookup, every
  DNS case, the config rewrite, the CLI exit codes; the minimal template's suite on `node:test`) and the 404
  pruning.
- A static export build with and without a data repository (blog, website, knowledge-base and landing-page data)
  holds the same pages as the normal build of the same tree, and the normal build is unchanged by this feature.
- `wrangler deploy --dry-run` accepts the generated config and `out/`; `wrangler dev` on them answers the pages,
  their RSC payloads and the 404s with the expected statuses.
