#!/bin/sh
# Builds the single-file app into public/index.html
cd "$(dirname "$0")/src"
mkdir -p ../public
{ cat head.html; echo '<script>'; echo '{'; cat core.js curate.js editor.js reel.js ui.js edit-ui.js pay.js; echo '}'; echo '</script>'; echo '</body></html>'; } > ../public/index.html
