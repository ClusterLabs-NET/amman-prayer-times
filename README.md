# Amman Prayer Times

Live at **https://ammanprayertimes.clusterlabs.net** — a static, installable page showing today's prayer times for Amman with a countdown to the next prayer.

- **Data:** [Jordan Ministry of Awqaf](https://www.awqaf.gov.jo/ar/Pages/PrayerTime) only (Amman is the site's default city).
- **Update:** `.github/workflows/update-times.yml` runs `scripts/scrape.mjs` daily (03:17 Amman) and on demand (*Actions → Update prayer times → Run workflow*). It commits `times.json`, which the page reads.
- **Time fix:** the site shows a 12-hour clock without AM/PM; Dhuhr gets +12 h if the hour is < 11, Asr/Maghrib/Isha +12 h if < 12. Jordan is UTC+3 all year.
- **Settings** (top of the script in `index.html`): `HIJRI_SHIFT` (± days), `WARN_MINUTES` (10), `USE_24H` (false).

Install on iPhone: open the site in Safari → Share → *Add to Home Screen*.
