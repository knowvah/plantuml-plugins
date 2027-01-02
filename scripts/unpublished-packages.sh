#!/usr/bin/env bash
#
# Prints a JSON list of the released packages whose current version is not on
# npm yet, such as ["packages/core"]. Changes nothing. Used by release.yml.
#
# The list and its order come from the release-please manifest, so private
# packages are never in it. A package that npm does not know at all is left out
# with a warning: its first version has to be published by hand. Any answer from
# npm but "yes" or "no" is an error: guessing could skip a release without
# anyone noticing.
#
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

REGISTRY="${NPM_REGISTRY:-https://registry.npmjs.org}"

# Prints 200 or 404 for a path of the registry.
npm_status() {
  local status
  status="$(curl --silent --output /dev/null --write-out '%{http_code}' \
    --max-time 30 --retry 3 "$REGISTRY/$1")" || true
  case "$status" in
    200 | 404) echo "$status" ;;
    *) echo "npm answered $status for $1. Run this again later." >&2; return 1 ;;
  esac
}

missing=()
for dir in $(jq -r 'keys_unsorted[]' .release-please-manifest.json); do
  name="$(jq -r .name "$dir/package.json")"
  version="$(jq -r .version "$dir/package.json")"
  path="${name/\//%2f}"
  status="$(npm_status "$path/$version")"
  [ "$status" = 200 ] && continue
  status="$(npm_status "$path")"
  if [ "$status" = 404 ]; then
    echo "::warning::$name is not on npm. Publish its first version by hand, see CONTRIBUTING.md." >&2
  else
    missing+=("$dir")
  fi
done
jq --null-input --compact-output '$ARGS.positional' --args ${missing[@]+"${missing[@]}"}
