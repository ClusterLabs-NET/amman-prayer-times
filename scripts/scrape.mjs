// Scrapes Amman prayer times from the Jordan Ministry of Awqaf and writes times.json.
// Source: https://www.awqaf.gov.jo/ar/Pages/PrayerTime (Amman is the default city).
// Usage: node scripts/scrape.mjs [--file saved.html] [--out times.json]
import { readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";

const SOURCE = "https://www.awqaf.gov.jo/ar/Pages/PrayerTime";
const KEYS = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"];

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const OUT = opt("--out") || "times.json";

// --rows rows.json : [["DD/MM/YYYY","hh:mm:ss" x6], ...] read from the Awqaf table in a browser in Jordan
async function rowsToHtml(file) {
  const rows = JSON.parse(await readFile(file, "utf8"));
  return rows.map((r, i) => `<span id="MainContent_gvWebparts_lbldate_${i}">${r[0]}</span>` +
    r.slice(1).map((t, j) => `<span id="MainContent_gvWebparts_Labpayr${j + 1}_${i}">${t}</span>`).join("")).join("\n");
}

async function getHtml() {
  if (opt("--rows")) return rowsToHtml(opt("--rows"));
  const file = opt("--file");
  if (file) return readFile(file, "utf8");
  let lastErr;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(SOURCE, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; AmmanPrayerTimes/1.0; +https://ammanprayertimes.clusterlabs.net)",
          "Accept": "text/html,application/xhtml+xml",
          "Accept-Language": "ar,en;q=0.8",
        },
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) {
      lastErr = e;
      console.warn(`Attempt ${attempt} failed: ${e.message}`);
      await new Promise((r) => setTimeout(r, attempt * 5000));
    }
  }
  // Fallback: curl over IPv4 with a long connect timeout (some .gov.jo hosts are slow or IPv6-broken).
  try {
    console.warn("Trying curl -4 fallback...");
    return execFileSync("curl", ["-4", "-sSL", "--fail", "--connect-timeout", "60", "-m", "120",
      "-A", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36",
      SOURCE], { encoding: "utf8", maxBuffer: 20e6 });
  } catch (e) {
    console.warn(`curl fallback failed: ${e.message}`);
  }
  throw lastErr;
}

function span(html, id) {
  const m = html.match(new RegExp(`id="${id}"[^>]*>\\s*([^<]*?)\\s*<`));
  return m ? m[1].trim() : null;
}

// The site gives a 12-hour clock with no AM/PM.
function to24(raw, key) {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(raw || "");
  if (!m) throw new Error(`Bad time for ${key}: "${raw}"`);
  let h = +m[1];
  const min = +m[2];
  if (key === "dhuhr" && h < 11) h += 12;
  if ((key === "asr" || key === "maghrib" || key === "isha") && h < 12) h += 12;
  if (h > 23 || min > 59) throw new Error(`Out of range time for ${key}: "${raw}"`);
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

function parse(html) {
  const days = [];
  for (let i = 0; i < 60; i++) {
    const d = span(html, `MainContent_gvWebparts_lbldate_${i}`);
    if (!d) break;
    const dm = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(d);
    if (!dm) throw new Error(`Bad date in row ${i}: "${d}"`);
    const row = { date: `${dm[3]}-${dm[2].padStart(2, "0")}-${dm[1].padStart(2, "0")}` };
    KEYS.forEach((k, j) => { row[k] = to24(span(html, `MainContent_gvWebparts_Labpayr${j + 1}_${i}`), k); });
    // sanity: strictly increasing through the day
    for (let j = 1; j < KEYS.length; j++) {
      if (row[KEYS[j]] <= row[KEYS[j - 1]]) throw new Error(`Times out of order on ${row.date}: ${JSON.stringify(row)}`);
    }
    days.push(row);
  }
  if (days.length === 0) throw new Error("No rows found in #MainContent_gvWebparts");
  return days;
}

const html = await getHtml();
const fresh = parse(html);

// Merge with the existing file: new rows win; keep a few recent past days as a cushion.
let old = [];
try { old = JSON.parse(await readFile(OUT, "utf8")).days || []; } catch {}
const byDate = new Map(old.map((d) => [d.date, d]));
for (const d of fresh) byDate.set(d.date, d);
const ammanToday = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
const cutoff = new Date(Date.parse(ammanToday) - 2 * 86400e3).toISOString().slice(0, 10);
const days = [...byDate.values()].filter((d) => d.date >= cutoff).sort((a, b) => a.date.localeCompare(b.date));

const prev = old.length ? JSON.stringify(old) : "";
const out = {
  city: "Amman",
  source: SOURCE,
  utcOffset: "+03:00",
  updated: prev === JSON.stringify(days) ? undefined : new Date().toISOString(),
  days,
};
if (!out.updated) {
  // Nothing changed: keep the previous timestamp so the commit step sees no diff.
  try { out.updated = JSON.parse(await readFile(OUT, "utf8")).updated; } catch {}
}
await writeFile(OUT, JSON.stringify(out, null, 2) + "\n");
console.log(`Wrote ${days.length} days (${days[0].date} → ${days.at(-1).date}) to ${OUT}`);
