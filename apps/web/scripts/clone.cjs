// Fetches the site's data repository (DATA_REPOSITORY) into .content/ before
// `next build` and `next dev` (the `prebuild` / `predev` scripts), so the build
// reads its copy, posts and pages from there (lib/data-repository.ts).
//
// It never fails the build: when DATA_REPOSITORY is unset, is not a git URL or
// cannot be fetched, it removes .content/, says why, and the build uses the
// committed files (lib/site.config.ts, content/blog, content/pages).
//
// Variables (see .env.example):
//   DATA_REPOSITORY  https clone URL, or `owner/repo` on GitHub. Never put a
//                    token in it: it is a build argument, not a secret.
//   GH_TOKEN         read token for a private repository on GitHub; it is only
//                    ever sent to https://github.com and never logged.
//   EVER_WORKS_SITE_GIT_TOKEN_URL + EVER_WORKS_SITE_GIT_TOKEN_SECRET
//                    the Ever Works token broker, used instead of GH_TOKEN
//                    when both are set.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { loadEnvConfig } = require('@next/env');
const git = require('isomorphic-git');
const http = require('isomorphic-git/http/node');
const { resolveSiteGitToken, isGitHubRemote, gitHubOnlyOnAuth } = require('./site-git-token.cjs');

const APP_DIR = path.join(__dirname, '..');
const CONTENT_DIR = path.join(APP_DIR, '.content');
/** A fetch that hangs must not hold the build: give up after three minutes. */
const FETCH_TIMEOUT_MS = 3 * 60 * 1000;
const PREFIX = '[data-repository]';

// The same .env files `next build` / `next dev` read.
loadEnvConfig(APP_DIR, process.env.npm_lifecycle_event === 'predev');

const raw = (process.env.DATA_REPOSITORY || '').trim();
/** Values that must never reach the log. */
const secrets = new Set([raw]);

function scrub(text) {
  let out = String(text);
  for (const secret of secrets) {
    if (secret) out = out.split(secret).join('***');
  }
  // Credentials written into any URL.
  return out.replace(/\/\/[^/\s@]+@/g, '//***@');
}

function info(message) {
  console.log(`${PREFIX} ${scrub(message)}`);
}

function warn(message) {
  console.warn(`${PREFIX} ${scrub(message)}`);
}

function remove(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

/** An https clone URL for DATA_REPOSITORY, or null when it names none. */
function cloneUrl(value) {
  if (/^https?:\/\//i.test(value)) return value;
  const ssh = /^git@github\.com:([\w.-]+\/[\w.-]+?)(?:\.git)?$/i.exec(value);
  if (ssh) return `https://github.com/${ssh[1]}`;
  if (/^[\w.-]+\/[\w.-]+$/.test(value)) return `https://github.com/${value}`;
  return null;
}

/** Host and path only: no credentials, query or fragment. */
function describe(url) {
  try {
    const { host, pathname } = new URL(url);
    return `${host}${pathname}`;
  } catch {
    return 'the data repository';
  }
}

function reason(error) {
  if (!error) return 'unknown error';
  const code = error.code || error.name;
  const message = error.message || String(error);
  return code && !message.startsWith(code) ? `${code}: ${message}` : message;
}

async function main() {
  if (!raw) {
    remove(CONTENT_DIR);
    info('DATA_REPOSITORY is not set: building with the committed content.');
    return;
  }
  const url = cloneUrl(raw);
  if (!url) {
    remove(CONTENT_DIR);
    warn(
      'DATA_REPOSITORY is neither an https clone URL nor owner/repo: building with the committed content.'
    );
    return;
  }
  secrets.add(url);

  const token = await resolveSiteGitToken();
  secrets.add(token);
  if (token && !isGitHubRemote(url)) {
    warn('DATA_REPOSITORY is not a plain https://github.com URL: the token is not sent to it.');
  }

  // Into a fresh folder, moved into place only once complete, so a failed or
  // interrupted fetch never leaves a half checkout for the build to read.
  const staging = `${CONTENT_DIR}.tmp-${process.pid}`;
  remove(staging);
  let done = false;
  const timer = setTimeout(() => {
    if (done) process.exit(0);
    remove(staging);
    remove(CONTENT_DIR);
    warn(
      `Fetching ${describe(url)} took over ${FETCH_TIMEOUT_MS / 1000}s: building with the committed content.`
    );
    process.exit(0);
  }, FETCH_TIMEOUT_MS);
  timer.unref();

  try {
    await git.clone({
      fs,
      http,
      url,
      dir: staging,
      singleBranch: true,
      depth: 1,
      noTags: true,
      onAuth: token ? gitHubOnlyOnAuth(token) : undefined
    });
    const commit = await git.resolveRef({ fs, dir: staging, ref: 'HEAD' });
    remove(CONTENT_DIR);
    fs.renameSync(staging, CONTENT_DIR);
    info(`Fetched ${describe(url)} at ${commit.slice(0, 12)} into .content/.`);
  } catch (error) {
    remove(staging);
    remove(CONTENT_DIR);
    // GitHub answers 401 (or 404) for a private repository fetched without a token.
    const status = error && error.data && error.data.statusCode;
    const hint =
      !token && [401, 403, 404].includes(status) ? '; for a private repository set GH_TOKEN' : '';
    warn(
      `Could not fetch ${describe(url)} (${reason(error)})${hint}: building with the committed content.`
    );
  } finally {
    done = true;
    clearTimeout(timer);
  }
}

main().catch((error) => {
  // Never fail the build over the data repository.
  remove(CONTENT_DIR);
  warn(`Data repository step failed (${reason(error)}): building with the committed content.`);
});
