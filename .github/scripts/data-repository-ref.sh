#!/usr/bin/env bash
# Prints the commit the data repository's default branch points at, for the
# image build's DATA_REPOSITORY_REF build-arg (Dockerfile).
#
# Docker cannot see a change in the data repository: the site repository may
# not change at all when only the data does. The build step that fetches the
# data (scripts/clone.cjs) is cached by its inputs, so this commit is one of
# them: a new data commit runs that step again, an unchanged one reuses it.
#
# Env:
#   DATA_REPOSITORY        https clone URL or owner/repo on GitHub (the same
#                          value the build gets). Empty: prints nothing, and
#                          the image builds exactly as without a data
#                          repository.
#   DATA_REPOSITORY_TOKEN  optional read token for a private repository. Sent
#                          only to https://github.com, as an HTTP header (never
#                          in a URL or on a command line), and never printed.
#
# Output (stdout, one line):
#   ''                     DATA_REPOSITORY is empty
#   <commit sha>           the default branch's commit
#   unresolved-<unique>    the commit could not be read (unreachable, private
#                          without a token, not a URL): a value no earlier
#                          build used, so the data step runs again rather than
#                          reuse an older fetch. The build itself then decides
#                          (it falls back to the committed content).
#
# Never fails: exit status is always 0.

set -u

unresolved() {
  echo "data-repository-ref: $1; the data step will run again." >&2
  printf 'unresolved-%s-%s-%s\n' "$(date +%s)" "${GITHUB_RUN_ID:-local}" "${GITHUB_RUN_ATTEMPT:-$$}"
  exit 0
}

raw="${DATA_REPOSITORY:-}"
# Trim surrounding whitespace, as scripts/clone.cjs does.
raw="${raw#"${raw%%[![:space:]]*}"}"
raw="${raw%"${raw##*[![:space:]]}"}"
if [ -z "$raw" ]; then
  echo "data-repository-ref: no data repository configured." >&2
  exit 0
fi

# The same forms scripts/clone.cjs accepts.
case "$raw" in
  https://*) url="$raw" ;;
  git@github.com:*)
    url="https://github.com/${raw#git@github.com:}"
    url="${url%.git}"
    ;;
  *)
    if printf '%s' "$raw" | grep -Eq '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$'; then
      url="https://github.com/$raw"
    else
      unresolved "DATA_REPOSITORY is neither an https clone URL nor owner/repo"
    fi
    ;;
esac

# Host and path only, for the log: no credentials, query or fragment.
where="$(printf '%s' "$url" | sed -E 's|^https://([^/@]*@)?||; s|[?#].*$||')"

# remote_head [header]: `git ls-remote <url> HEAD`, outside the site checkout
# (whose own git config can hold the workflow's credential for the site
# repository, from actions/checkout) and with no credential helper, so only
# the given header, if any, is sent. The header is scoped to
# https://github.com/ by git's own URL matching: another host, a port other
# than 443, or `github.com@other.host` never gets it. It travels in the
# environment, never on a command line. No prompt, no trace output (it would
# show the header).
remote_head() {
  local scratch status
  scratch="$(mktemp -d)" || return 1
  out="$(
    cd "$scratch" || exit 1
    unset GIT_TRACE GIT_TRACE_CURL GIT_CURL_VERBOSE GIT_TRACE_PACKET GIT_ASKPASS SSH_ASKPASS \
      GIT_CONFIG_COUNT GIT_CONFIG_PARAMETERS
    if [ -n "${1:-}" ]; then
      export GIT_CONFIG_COUNT=1
      export GIT_CONFIG_KEY_0='http.https://github.com/.extraheader'
      export GIT_CONFIG_VALUE_0="$1"
    fi
    GIT_TERMINAL_PROMPT=0 timeout 60 git -c credential.helper= ls-remote -- "$url" HEAD 2>/dev/null
  )"
  status=$?
  rmdir "$scratch" 2>/dev/null
  return "$status"
}

header=""
if [ -n "${DATA_REPOSITORY_TOKEN:-}" ]; then
  header="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$DATA_REPOSITORY_TOKEN" | base64 | tr -d '\n')"
fi
unset DATA_REPOSITORY_TOKEN

out=""
# A token that cannot read the repository (an expired short-lived one) must not
# hide a public repository: then try once without it.
if ! remote_head "$header"; then
  if [ -z "$header" ] || ! remote_head ""; then
    unresolved "could not read $where"
  fi
fi
unset header

sha="$(printf '%s\n' "$out" | awk '$2 == "HEAD" { print $1; exit }')"
if ! printf '%s' "$sha" | grep -Eq '^([0-9a-f]{40}|[0-9a-f]{64})$'; then
  unresolved "$where answered without a HEAD commit"
fi

echo "data-repository-ref: $where at ${sha:0:12}." >&2
printf '%s\n' "$sha"
