# README visuals

The README screenshots are local captures of the static `site/` preview, not screenshots of a signed-in customer workspace. The sample report is the committed OpenDPE snapshot; its date, evidence scope and projected score are shown in the report. The console capture shows the public entry screen, without credentials or customer data.

## Refresh the diagrams

From the repository root:

```bash
node scripts/render-readme-visuals.mjs
```

The script writes the English and French journey and connection SVGs to `site/assets/readme/`. Edit the copy in the script and regenerate both languages together.

## Refresh the screenshots

Serve the static site locally (for example `python -m http.server 18743 --bind 127.0.0.1 --directory site`). Capture the visible viewport of `/console/?lang=en#c-public-read`, `/console/?lang=fr#c-public-read`, `/fr/` and `/reports/opendpe.html` into the corresponding PNG files in `site/assets/readme/`. Use a clean browser profile, reject optional cookies on the homepage and check the report date and language before updating the README captions. Do not capture authenticated workspaces or credentials.
