#!/bin/sh
# The site is the files themselves: copies web/ (the editor, embed.html, 404.html, hosts.json),
# the schema and the CNAME into _site/, which GitHub Pages publishes. No bundler, no base path:
# every address in the pages is relative, so it works at a domain's root and under any folder.
#   sh scripts/build.sh [out-dir]
set -e
cd "$(dirname "$0")/.."
OUT=${1:-_site}
rm -rf "$OUT"
mkdir -p "$OUT/schema" "$OUT/examples"
cp web/*.html web/*.js web/*.css web/*.json web/*.svg "$OUT/"
cp schema/*.json "$OUT/schema/"
cp examples/*.json "$OUT/examples/"
cp CNAME .nojekyll "$OUT/"
cp LICENSE KITS-LICENSE "$OUT/"
echo "built $OUT: $(find "$OUT" -type f | wc -l) files"
