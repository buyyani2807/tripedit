#!/bin/sh
# Builds the single-file app into public/index.html
cd "$(dirname "$0")/src"
mkdir -p ../public
{ cat head.html; echo '<script>'; echo '{'; cat core.js curate.js editor.js reel.js ui.js edit-ui.js pay.js landing.js; echo '}'; echo '</script>'; echo '</body></html>'; } > ../public/index.html
mkdir -p ../docs && cp ../public/index.html ../docs/index.html && touch ../docs/.nojekyll  # GitHub Pages copy
