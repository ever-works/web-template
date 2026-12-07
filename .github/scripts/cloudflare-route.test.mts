// Tests for cloudflare-route.mts: `node --test .github/scripts/cloudflare-route.test.mts` (root: `pnpm test:scripts`).
// The same cases as the minimal template's vitest suite, on node:test so the template needs no test dependency.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  ROUTE_RECORD_CONTENT,
  ROUTE_RECORD_MARKER,
  assertHostname,
  cloudflareApi,
  ensureProxiedRecord,
  findProxiedWildcard,
  findZone,
  hasRouteRecord,
  hasWorkerRoute,
  isCustomDomainLimitError,
  isMainModule,
  main,
  withRoute,
  zoneCandidates,
  type CloudflareApi,
  type FetchLike
} from './cloudflare-route.mts';

const ESC = String.fromCharCode(27);

/** The error wrangler 4 printed on awesome-rmm-website (run 44992340328, 2026-11-22), ANSI codes included. */
const LIMIT_LOG = [
  `${ESC}[31m✘ ${ESC}[41;31m[${ESC}[41;97mERROR${ESC}[41;31m]${ESC}[0m ${ESC}[1mTrigger configuration for "***" was only partially updated:${ESC}[0m`,
  '    Custom domains:',
  '      - A request to the Cloudflare API (/accounts/***/workers/scripts/***/domains/records) failed.',
  `        - You have exceeded the limit of 100 Workers custom domains on zone 'ever.works'. Please refer to the Workers documentation: ${ESC}[4mhttps://developers.cloudflare.com/workers/platform/limits/#number-of-custom-domains-per-zone${ESC}[0m for more details. [code: 100122]`
].join('\n');

interface Call {
  method: string;
  path: string;
  body?: unknown;
}

/** Asserts that every key of `expected` deep-equals the same key of `actual` (vitest's toMatchObject). */
function assertMatches(actual: unknown, expected: Record<string, unknown>): void {
  assert.ok(
    typeof actual === 'object' && actual !== null,
    `expected an object, got ${String(actual)}`
  );
  for (const [key, value] of Object.entries(expected)) {
    assert.deepEqual((actual as Record<string, unknown>)[key], value, `key ${key}`);
  }
}

/** Fake API over an in-memory zone list and DNS table. */
function fakeApi(
  zones: { id: string; name: string }[],
  records: Record<string, unknown>[] = [],
  routes: { pattern: string; script?: string }[] = []
): { api: CloudflareApi; calls: Call[] } {
  const calls: Call[] = [];
  const api: CloudflareApi = async (method, path, body) => {
    calls.push({ method, path, body });
    const url = new URL(`https://x${path}`);
    if (method === 'GET' && url.pathname === '/zones') {
      return zones.filter((z) => z.name === url.searchParams.get('name'));
    }
    if (method === 'GET' && url.pathname.endsWith('/workers/routes')) {
      return routes;
    }
    if (method === 'GET' && url.pathname.endsWith('/dns_records')) {
      return records.filter((r) => r.name === url.searchParams.get('name'));
    }
    if (method === 'POST' && url.pathname.endsWith('/dns_records')) {
      records.push(body as Record<string, unknown>);
      return body;
    }
    throw new Error(`unexpected ${method} ${path}`);
  };
  return { api, calls };
}

describe('isCustomDomainLimitError', () => {
  it('matches the real wrangler error for the per-zone custom-domain limit', () => {
    assert.equal(isCustomDomainLimitError(LIMIT_LOG), true);
  });

  it('does not match other deploy failures', () => {
    assert.equal(isCustomDomainLimitError('Authentication error [code: 10000]'), false);
    assert.equal(
      isCustomDomainLimitError(
        'Custom domains:\n - hostname already has externally managed DNS records'
      ),
      false
    );
  });
});

describe('hostnames and zones', () => {
  it('accepts lowercase hostnames and rejects anything else', () => {
    assert.equal(assertHostname('crm.ever.works'), 'crm.ever.works');
    for (const bad of [
      'CRM.ever.works',
      'ever',
      'a..b',
      'crm.ever.works/x',
      'x.ever.works&name=evil',
      '',
      undefined
    ]) {
      assert.throws(() => assertHostname(bad), /CLOUDFLARE_HOSTNAME/);
    }
  });

  it('lists parent domains longest first, down to two labels', () => {
    assert.deepEqual(zoneCandidates('a.b.example.com'), [
      'a.b.example.com',
      'b.example.com',
      'example.com'
    ]);
    assert.deepEqual(zoneCandidates('example.com'), ['example.com']);
  });

  it('finds the longest zone the token can read, scoped to the account', async () => {
    const { api, calls } = fakeApi([{ id: 'z1', name: 'ever.works' }]);
    assert.deepEqual(await findZone(api, 'rmm.ever.works', { accountId: 'acc' }), {
      id: 'z1',
      name: 'ever.works'
    });
    assert.deepEqual(
      calls.map((c) => c.path),
      ['/zones?name=rmm.ever.works&account.id=acc', '/zones?name=ever.works&account.id=acc']
    );
  });

  it('uses CLOUDFLARE_ZONE_NAME only when it contains the hostname', async () => {
    const { api, calls } = fakeApi([{ id: 'z2', name: 'b.example.com' }]);
    assert.deepEqual(await findZone(api, 'a.b.example.com', { zoneName: 'b.example.com' }), {
      id: 'z2',
      name: 'b.example.com'
    });
    assert.equal(calls.length, 1);
    await assert.rejects(
      findZone(api, 'a.b.example.com', { zoneName: 'other.com' }),
      /does not contain/
    );
  });

  it('fails clearly when no zone is readable', async () => {
    const { api } = fakeApi([]);
    await assert.rejects(findZone(api, 'rmm.ever.works'), /tried rmm.ever.works, ever.works/);
  });
});

describe('ensureProxiedRecord', () => {
  it('creates a proxied AAAA 100:: record with the marker comment when the host has none', async () => {
    const { api, calls } = fakeApi([], [{ type: 'TXT', name: 'rmm.ever.works', content: 'v=x' }]);
    assert.deepEqual(
      await ensureProxiedRecord(api, 'z1', 'rmm.ever.works', { workerName: 'ew-rmm' }),
      {
        status: 'created',
        type: 'AAAA',
        content: ROUTE_RECORD_CONTENT
      }
    );
    const post = calls.find((c) => c.method === 'POST');
    assert.equal(post?.path, '/zones/z1/dns_records');
    assert.deepEqual(post?.body, {
      type: 'AAAA',
      name: 'rmm.ever.works',
      content: '100::',
      proxied: true,
      ttl: 1,
      comment: `${ROUTE_RECORD_MARKER}: ew-rmm`
    });
  });

  it('reuses the record it created for the same Worker and creates nothing', async () => {
    const { api, calls } = fakeApi(
      [],
      [
        {
          type: 'AAAA',
          name: 'rmm.ever.works',
          content: '100::',
          proxied: true,
          comment: `${ROUTE_RECORD_MARKER}: ew-rmm`
        }
      ]
    );
    assertMatches(
      await ensureProxiedRecord(api, 'z1', 'rmm.ever.works', { workerName: 'ew-rmm' }),
      {
        status: 'existing',
        type: 'AAAA'
      }
    );
    assert.equal(
      calls.some((c) => c.method === 'POST'),
      false
    );
  });

  it('refuses a proxied record that serves another site (no traffic takeover)', async () => {
    const { api, calls } = fakeApi(
      [],
      [{ type: 'CNAME', name: 'docs.ever.works', content: 'docs.example.net', proxied: true }]
    );
    await assert.rejects(
      ensureProxiedRecord(api, 'z1', 'docs.ever.works', { workerName: 'ew-docs' }),
      /did not create for ew-docs: CNAME docs.example.net \(proxied\).*take over/
    );
    assert.equal(
      calls.some((c) => c.method === 'POST'),
      false
    );
  });

  it("refuses another Worker's custom domain or route record", async () => {
    const customDomain = fakeApi(
      [],
      [{ type: 'AAAA', name: 'a.ever.works', content: '100::', proxied: true }]
    );
    await assert.rejects(
      ensureProxiedRecord(customDomain.api, 'z1', 'a.ever.works', { workerName: 'ew-a' }),
      /AAAA 100:: \(proxied\)/
    );
    const otherRoute = fakeApi(
      [],
      [
        {
          type: 'AAAA',
          name: 'a.ever.works',
          content: '100::',
          proxied: true,
          comment: `${ROUTE_RECORD_MARKER}: ew-other`
        }
      ]
    );
    await assert.rejects(
      ensureProxiedRecord(otherRoute.api, 'z1', 'a.ever.works', { workerName: 'ew-a' }),
      /ew-other/
    );
    assert.equal(
      [...customDomain.calls, ...otherRoute.calls].some((c) => c.method === 'POST'),
      false
    );
  });

  it('adopts an existing proxied record only when told to', async () => {
    const { api, calls } = fakeApi(
      [],
      [
        {
          type: 'AAAA',
          name: 'a.ever.works',
          content: '100::',
          proxied: true,
          comment: 'placeholder'
        }
      ]
    );
    assertMatches(
      await ensureProxiedRecord(api, 'z1', 'a.ever.works', {
        workerName: 'ew-a',
        adoptExisting: true
      }),
      { status: 'existing' }
    );
    assert.equal(
      calls.some((c) => c.method === 'POST'),
      false
    );
  });

  it('refuses unproxied records, even with adoption on', async () => {
    const { api, calls } = fakeApi(
      [],
      [{ type: 'A', name: 'rmm.ever.works', content: '192.0.2.1', proxied: false }]
    );
    await assert.rejects(
      ensureProxiedRecord(api, 'z1', 'rmm.ever.works', {
        workerName: 'ew-rmm',
        adoptExisting: true
      }),
      /did not create for ew-rmm: A 192[.]0[.]2[.]1[.] A Workers route/
    );
    assert.equal(
      calls.some((c) => c.method === 'POST'),
      false
    );
  });

  it('ignores records of other names returned by the API', async () => {
    const { api } = fakeApi([], []);
    const wrapped: CloudflareApi = async (method, path, body) =>
      method === 'GET' && path.includes('dns_records')
        ? [{ type: 'AAAA', name: 'other.ever.works', content: '100::', proxied: true }]
        : api(method, path, body);
    assertMatches(await ensureProxiedRecord(wrapped, 'z1', 'rmm.ever.works'), {
      status: 'created'
    });
  });
});

describe('proxied wildcard (no record of its own)', () => {
  const wildcard = {
    type: 'CNAME',
    name: '*.ever.works',
    content: 't1.cfargotunnel.com',
    proxied: true,
    comment: 'wildcard'
  };

  it('creates no record when a proxied *.<parent> record already answers the host', async () => {
    const { api, calls } = fakeApi([], [wildcard]);
    assert.deepEqual(
      await ensureProxiedRecord(api, 'z1', 'new-dir.ever.works', { workerName: 'ew-new-dir' }),
      {
        status: 'wildcard',
        type: 'CNAME',
        content: 't1.cfargotunnel.com'
      }
    );
    assert.equal(
      calls.some((c) => c.method === 'POST'),
      false
    );
  });

  it('still refuses a host that has records of its own, wildcard or not', async () => {
    const { api, calls } = fakeApi(
      [],
      [
        wildcard,
        { type: 'CNAME', name: 'docs.ever.works', content: 'docs-site.example', proxied: true }
      ]
    );
    await assert.rejects(
      ensureProxiedRecord(api, 'z1', 'docs.ever.works', { workerName: 'ew-docs' }),
      /already has DNS records/
    );
    assert.equal(
      calls.some((c) => c.method === 'POST'),
      false
    );
  });

  it('still creates its record when the wildcard is DNS-only', async () => {
    const { api } = fakeApi([], [{ ...wildcard, proxied: false }]);
    assert.deepEqual(
      await ensureProxiedRecord(api, 'z1', 'new-dir.ever.works', { workerName: 'ew-new-dir' }),
      {
        status: 'created',
        type: 'AAAA',
        content: ROUTE_RECORD_CONTENT
      }
    );
  });

  it('only the direct parent wildcard counts (one level, like Universal SSL)', async () => {
    const { api } = fakeApi([], [wildcard]);
    assert.equal(await findProxiedWildcard(api, 'z1', 'a.b.ever.works'), undefined);
    assertMatches(await findProxiedWildcard(api, 'z1', 'b.ever.works'), { name: '*.ever.works' });
  });

  it('hasWorkerRoute finds an existing <host>/* route for the Worker', async () => {
    const { api } = fakeApi(
      [],
      [],
      [
        { pattern: 'new-dir.ever.works/*', script: 'ew-new-dir' },
        { pattern: 'other.ever.works/*', script: 'ew-other' }
      ]
    );
    assert.equal(await hasWorkerRoute(api, 'z1', 'new-dir.ever.works', 'ew-new-dir'), true);
    assert.equal(await hasWorkerRoute(api, 'z1', 'new-dir.ever.works', 'ew-someone-else'), false);
    assert.equal(await hasWorkerRoute(api, 'z1', 'missing.ever.works', 'ew-new-dir'), false);
  });
});

describe('hasRouteRecord and withRoute', () => {
  it('recognises only proxied records this script created', async () => {
    const ours = fakeApi(
      [],
      [
        {
          type: 'AAAA',
          name: 'a.ever.works',
          content: '100::',
          proxied: true,
          comment: `${ROUTE_RECORD_MARKER}: ew-a`
        }
      ]
    );
    const foreign = fakeApi(
      [],
      [{ type: 'AAAA', name: 'a.ever.works', content: '100::', proxied: true, comment: 'manual' }]
    );
    assert.equal(await hasRouteRecord(ours.api, 'z1', 'a.ever.works', 'ew-a'), true);
    assert.equal(await hasRouteRecord(ours.api, 'z1', 'a.ever.works', 'ew-other'), false);
    assert.equal(await hasRouteRecord(foreign.api, 'z1', 'a.ever.works', 'ew-a'), false);
  });

  it('replaces the custom-domain route with a zone route and keeps the rest', () => {
    const config = {
      name: 'ew-rmm',
      routes: [{ pattern: 'rmm.ever.works', custom_domain: true }],
      workers_dev: false
    };
    assert.deepEqual(withRoute(config, 'rmm.ever.works', 'z1'), {
      name: 'ew-rmm',
      routes: [{ pattern: 'rmm.ever.works/*', zone_id: 'z1' }],
      workers_dev: false
    });
  });
});

describe('cloudflareApi', () => {
  it('sends the bearer token and returns result', async () => {
    let seen: Parameters<FetchLike> | undefined;
    const fetchImpl: FetchLike = async (...args) => {
      seen = args;
      return { ok: true, status: 200, json: async () => ({ success: true, result: [1] }) };
    };
    assert.deepEqual(await cloudflareApi('t0k', fetchImpl)('GET', '/zones?name=a.b'), [1]);
    assert.equal(seen?.[0], 'https://api.cloudflare.com/client/v4/zones?name=a.b');
    assert.equal(seen?.[1].headers.Authorization, 'Bearer t0k');
  });

  it('throws with Cloudflare error codes and without the query string', async () => {
    const fetchImpl: FetchLike = async () => ({
      ok: false,
      status: 403,
      json: async () => ({
        success: false,
        errors: [{ code: 10000, message: 'Authentication error' }]
      })
    });
    await assert.rejects(cloudflareApi('t', fetchImpl)('GET', '/zones?name=secret'), (err: Error) =>
      err.message.includes('Cloudflare API GET /zones failed: Authentication error [code: 10000]')
    );
  });

  it('requires a token', () => {
    assert.throws(() => cloudflareApi(undefined), /CLOUDFLARE_API_TOKEN/);
  });
});

describe('main', () => {
  /** Fake fetch backed by the same in-memory tables as fakeApi. */
  function fakeFetch(
    zones: { id: string; name: string }[],
    records: Record<string, unknown>[]
  ): FetchLike {
    const { api } = fakeApi(zones, records);
    return async (url, init) => {
      const path = url.replace('https://api.cloudflare.com/client/v4', '');
      const result = await api(
        init.method as 'GET' | 'POST',
        path,
        init.body ? JSON.parse(init.body) : undefined
      );
      return { ok: true, status: 200, json: async () => ({ success: true, result }) };
    };
  }
  const env = {
    CLOUDFLARE_API_TOKEN: 't',
    CLOUDFLARE_ACCOUNT_ID: 'acc',
    CLOUDFLARE_HOSTNAME: 'rmm.ever.works',
    CLOUDFLARE_WORKER_NAME: 'ew-rmm'
  };

  it('ensure creates the record and rewrites the wrangler config', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cf-route-'));
    const configPath = join(dir, 'wrangler.deploy.json');
    writeFileSync(
      configPath,
      JSON.stringify({
        name: 'ew-rmm',
        routes: [{ pattern: 'rmm.ever.works', custom_domain: true }]
      })
    );
    const records: Record<string, unknown>[] = [];
    const lines: string[] = [];
    const code = await main(['ensure', '--config', configPath], env, {
      fetchImpl: fakeFetch([{ id: 'z1', name: 'ever.works' }], records),
      log: (l) => lines.push(l)
    });
    assert.equal(code, 0);
    assert.deepEqual(JSON.parse(readFileSync(configPath, 'utf8')).routes, [
      { pattern: 'rmm.ever.works/*', zone_id: 'z1' }
    ]);
    assert.equal(records.length, 1);
    assert.equal(
      lines[0],
      'created proxied DNS record rmm.ever.works AAAA 100:: on zone ever.works'
    );

    // A second deploy keeps the record it made and recognises the host as a route.
    lines.length = 0;
    await main(['ensure', '--config', configPath], env, {
      fetchImpl: fakeFetch([{ id: 'z1', name: 'ever.works' }], records),
      log: (l) => lines.push(l)
    });
    assert.equal(records.length, 1);
    assert.equal(
      lines[0],
      'kept the existing proxied AAAA record of rmm.ever.works on zone ever.works'
    );
    assert.equal(
      await main(['has-route'], env, {
        fetchImpl: fakeFetch([{ id: 'z1', name: 'ever.works' }], records),
        log: () => {}
      }),
      0
    );
  });

  it('has-route answers 1 (try the custom domain) when the API fails', async () => {
    const failing: FetchLike = async () => ({ ok: false, status: 500, json: async () => ({}) });
    const lines: string[] = [];
    assert.equal(
      await main(['has-route'], env, { fetchImpl: failing, log: (l) => lines.push(l) }),
      1
    );
    assert.match(lines[0], /could not check for an existing route/);
  });

  it('is-limit-error reads a log file', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cf-route-'));
    writeFileSync(join(dir, 'limit.log'), LIMIT_LOG);
    writeFileSync(join(dir, 'other.log'), 'Authentication error [code: 10000]');
    assert.equal(await main(['is-limit-error', join(dir, 'limit.log')], env), 0);
    assert.equal(await main(['is-limit-error', join(dir, 'other.log')], env), 1);
  });

  it('rejects unknown commands', async () => {
    await assert.rejects(main(['deploy'], env), /unknown command/);
  });
});

// Not in the minimal template's suite: the command line itself, started the way the workflow starts it.
describe('command line', () => {
  const script = fileURLToPath(new URL('./cloudflare-route.mts', import.meta.url));
  const logs = mkdtempSync(join(tmpdir(), 'cf-route-cli-'));
  writeFileSync(join(logs, 'limit.log'), LIMIT_LOG);
  writeFileSync(join(logs, 'other.log'), 'Authentication error [code: 10000]');
  // No Cloudflare variables: none of these commands may reach the API.
  const run = (path: string, ...args: string[]) =>
    spawnSync(process.execPath, [path, ...args], {
      encoding: 'utf8',
      env: { PATH: process.env.PATH ?? '', SYSTEMROOT: process.env.SYSTEMROOT ?? '' }
    });

  for (const how of ['directly', 'through a symlinked or junctioned folder']) {
    it(`answers with the exit code of main() when started ${how}`, () => {
      let path = script;
      if (how !== 'directly') {
        const link = join(mkdtempSync(join(tmpdir(), 'cf-route-link-')), 'scripts');
        symlinkSync(dirname(script), link, 'junction');
        path = join(link, 'cloudflare-route.mts');
      }
      assert.equal(run(path, 'is-limit-error', join(logs, 'limit.log')).status, 0);
      assert.equal(run(path, 'is-limit-error', join(logs, 'other.log')).status, 1);
      const unknown = run(path, 'no-such-command');
      assert.equal(unknown.status, 2);
      assert.match(
        unknown.stderr,
        /::error title=Cloudflare route fallback::unknown command "no-such-command"/
      );
    });
  }

  it('isMainModule is false without argv[1], for a missing path and for another file', () => {
    assert.equal(isMainModule(undefined, import.meta.url), false);
    assert.equal(isMainModule(join(logs, 'missing.mts'), import.meta.url), false);
    assert.equal(isMainModule(script, import.meta.url), false);
  });
});
