#!/bin/sh
# Builds the single-file app into public/index.html (public/vendor holds the on-device AI models and runtime)
cd "$(dirname "$0")/src"
mkdir -p ../public
{ cat head.html; echo '<script>'; echo '{'; sed 's/^export const TRENDS =/const TRENDS_BUILTIN =/' ../functions/_lib/trends.js; cat core.js fx.js curate.js editor.js seg.js reel.js ui.js vlog.js vlog-ui.js edit-ui.js pay.js grow.js photos.js landing.js; echo '}'; echo '</script>'; echo '</body></html>'; } > ../public/index.html
