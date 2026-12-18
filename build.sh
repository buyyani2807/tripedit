#!/bin/sh
# Builds the single-file app into public/index.html (public/vendor holds the on-device AI models and runtime),
# plus public/sw.js (offline cache, versioned per build), public/lang/*.json (menu translations)
# and, from seo/pages.mjs, the search-engine guide pages, sitemap.xml and robots.txt.
# If esbuild is installed (npm install), the script and styles are minified: about 20% less to download on mobile data.
set -e
cd "$(dirname "$0")"
mkdir -p public/lang
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
cp src/lang/*.json public/lang/
# search-engine pages (trip-reel-maker.html...), sitemap.xml and robots.txt
if command -v node >/dev/null 2>&1; then node seo/pages.mjs; else echo "build: node not found, SEO pages not rebuilt" >&2; fi
LANGHASH=$(cat src/lang/*.json | sha1sum | cut -c1-10)
BUILD=$(cat src/*.js src/head.html src/lang/*.json | sha1sum | cut -c1-7)
<<<<<<< HEAD
( cd src; echo '{'; sed 's/^export const TRENDS =/const TRENDS_BUILTIN =/' ../functions/_lib/trends.js; sed -e 's/^export const TEMPLATES =/const TEMPLATES_BUILTIN =/' -e 's/^export //' ../functions/_lib/templates.js; cat core.js fx.js curate.js story.js places.js landmap.js tripmap.js outing.js editor.js editx.js seg.js reel.js ui.js best.js people.js sound.js timeline.js vlog.js vstory.js vlog-ui.js vcut.js tpl.js triptpl.js voiceover.js stops.js mapsplit.js stabilize.js songs.js edit-ui.js pay.js grow.js wa.js memories.js account.js friends.js ftpick.js recap.js photos.js backup.js landing.js aihub.js aivideo.js avatar.js print.js event.js evai.js i18n.js pwa.js; echo '}' ) | sed -e "s/__LANGHASH__/$LANGHASH/" -e "s/__BUILD__/$BUILD/" > "$TMP/app.js"
=======
( cd src; echo '{'; sed 's/^export const TRENDS =/const TRENDS_BUILTIN =/' ../functions/_lib/trends.js; sed -e 's/^export const TEMPLATES =/const TEMPLATES_BUILTIN =/' -e 's/^export //' ../functions/_lib/templates.js; cat core.js fx.js curate.js story.js places.js landmap.js tripmap.js outing.js editor.js editx.js seg.js reel.js ui.js best.js people.js sound.js timeline.js vlog.js vstory.js vlog-ui.js vcut.js tpl.js quick.js triptpl.js voiceover.js stops.js mapsplit.js stabilize.js songs.js edit-ui.js pay.js grow.js wa.js memories.js account.js friends.js ftpick.js photos.js backup.js landing.js aihub.js aivideo.js avatar.js print.js event.js evai.js i18n.js pwa.js; echo '}' ) | sed -e "s/__LANGHASH__/$LANGHASH/" -e "s/__BUILD__/$BUILD/" > "$TMP/app.js"
>>>>>>> origin/main
# split head.html into what comes before <style>, the CSS, and the rest of the page
awk '/<style>/{exit} {print}' src/head.html > "$TMP/pre.html"
awk '/<style>/{f=1;next} /<\/style>/{f=0} f' src/head.html > "$TMP/app.css"
awk '/<\/style>/{f=1;next} f' src/head.html > "$TMP/post.html"
ESBUILD=node_modules/.bin/esbuild
if [ -x "$ESBUILD" ] && "$ESBUILD" --version >/dev/null 2>&1; then
  "$ESBUILD" "$TMP/app.js" --minify --target=es2020 --charset=utf8 --legal-comments=none --log-level=warning --outfile="$TMP/app.min.js"
  "$ESBUILD" "$TMP/app.css" --minify --charset=utf8 --log-level=warning --outfile="$TMP/app.min.css"
  mv "$TMP/app.min.js" "$TMP/app.js"; mv "$TMP/app.min.css" "$TMP/app.css"
else
  echo "build: esbuild not installed, writing an unminified build (run npm install to minify)" >&2
fi
{ cat "$TMP/pre.html"; printf '<style>'; cat "$TMP/app.css"; echo '</style>'; cat "$TMP/post.html"; echo '<script>'; cat "$TMP/app.js"; echo '</script>'; echo '</body></html>'; } > public/index.html
VERSION=$(cat public/index.html public/lang/*.json | sha1sum | cut -c1-12)
sed "s/__VERSION__/$VERSION/" src/sw.js > public/sw.js
echo "build: public/index.html $(wc -c < public/index.html) bytes, $(gzip -9c public/index.html | wc -c) gzipped, version $VERSION"
