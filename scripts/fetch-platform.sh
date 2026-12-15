#!/usr/bin/env bash
# Checks out the platform repository at the commit pinned in platform.lock into ./platform-src
# (or $PLATFORM_ROOT's parent when set). Needs only git and network access; the platform repo is public.
#   scripts/fetch-platform.sh            make platform-src match platform.lock
#   scripts/fetch-platform.sh --latest   check out the head of the platform's default branch instead (used by the bump workflow)
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
repo="$(sed -n 's/^repo=//p' "$root/platform.lock")"
sha="$(sed -n 's/^sha=//p' "$root/platform.lock")"
dest="${PLATFORM_ROOT:-$root/platform-src}"
ref="$sha"
[ "${1:-}" = "--latest" ] && ref="HEAD"
[ -n "$repo" ] && [ -n "$ref" ] || { echo "platform.lock needs repo= and sha=" >&2; exit 1; }
if [ -d "$dest/.git" ] && [ "$ref" != "HEAD" ] && [ "$(git -C "$dest" rev-parse HEAD)" = "$sha" ]; then
  echo "platform-src already at $sha"
  exit 0
fi
rm -rf "$dest"
mkdir -p "$dest"
git -C "$dest" init -q
git -C "$dest" remote add origin "https://github.com/$repo.git"
git -C "$dest" fetch -q --depth 1 origin "$ref"
git -C "$dest" checkout -q FETCH_HEAD
echo "platform-src: $repo @ $(git -C "$dest" rev-parse HEAD)"
