# Dagplanner

Static page on GitHub Pages. The day's data lives in `data.enc.json`, encrypted
with AES-GCM; the page asks for the password once and keeps it in the browser.

Publish a new day:

    node tools/publish.mjs path/to/vandaag.json

The password is read from `$DAGPLANNER_KEY` or `~/.config/dagplanner/key`
(never commit it).
