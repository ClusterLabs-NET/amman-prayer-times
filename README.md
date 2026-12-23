# Amman Prayer Times

Live at **https://ammanprayertimes.clusterlabs.net** — a static, installable page showing today's prayer times for Amman with a countdown to the next prayer.

- **Data:** [Jordan Ministry of Awqaf](https://www.awqaf.gov.jo/ar/Pages/PrayerTime) only (Amman is the site's default city).
- **Update:** the Awqaf site blocks connections from outside Jordan, so GitHub Actions can't reach it. A scheduled job (Sun & Wed, 13:23 Amman) reads the table in a browser in Amman, saves the rows to `rows.json`, runs `node scripts/scrape.mjs --rows rows.json` and commits `times.json`. Each run covers ~9 days.
- **Time fix:** the site shows a 12-hour clock without AM/PM; Dhuhr gets +12 h if the hour is < 11, Asr/Maghrib/Isha +12 h if < 12. Jordan is UTC+3 all year.
- **Settings** (top of the script in `index.html`): `HIJRI_SHIFT` (± days), `WARN_MINUTES` (10), `USE_24H` (false).

Install on iPhone: open the site in Safari → Share → *Add to Home Screen*.
