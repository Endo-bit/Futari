/* Looking back over the diary (build 65+). Pure helpers, no React, so they can
   be tested on their own: the days "on this day", a month's summary, search,
   and the HTML for "our book" (printed to PDF by the screen).

   A day is { dateIso, mine, partner } where mine / partner are pages
   ({ promptAnswer, happy, mind, next, mood, prompt }) or null. */

export const FIELDS = ["promptAnswer", "happy", "mind", "next"];
export const MOODS = ["smile", "meh", "zzz", "love"];

const pad = (n) => String(n).padStart(2, "0");

/** wrote anything at all */
export function hasText(page) {
  return !!(page && FIELDS.some((f) => String(page[f] || "").trim()));
}

/**
 * The same calendar day `months` months (or `days` days) before todayIso, or
 * null when that day doesn't exist (31 March minus a month).
 */
export function agoIso(todayIso, { months = 0, days = 0 }) {
  const [y, m, d] = todayIso.split("-").map(Number);
  if (months) {
    const total = y * 12 + (m - 1) - months;
    const ny = Math.floor(total / 12);
    const nm = (total % 12) + 1;
    const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
    if (d > last) return null;
    return `${ny}-${pad(nm)}-${pad(d)}`;
  }
  const t = new Date(Date.UTC(y, m - 1, d) - days * 864e5);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export const ON_THIS_DAY = [
  { key: "wgAgo1y", months: 12 },
  { key: "wgAgo6m", months: 6 },
  { key: "wgAgo1m", months: 1 },
];

/** The days from a year, half a year and a month ago that have something written. */
export function onThisDay(days, todayIso) {
  const byDate = new Map(days.map((d) => [d.dateIso, d]));
  const out = [];
  for (const a of ON_THIS_DAY) {
    const iso = agoIso(todayIso, a);
    if (!iso) continue;
    const day = byDate.get(iso);
    if (day && (hasText(day.mine) || hasText(day.partner))) out.push({ key: a.key, day });
  }
  return out;
}

/** "2026-12" for a date */
export const monthKey = (dateIso) => dateIso.slice(0, 7);

/** Moves a "YYYY-MM" key by `delta` months. */
export function shiftMonth(key, delta) {
  const [y, m] = key.split("-").map(Number);
  const total = y * 12 + (m - 1) + delta;
  return `${Math.floor(total / 12)}-${pad((total % 12 + 12) % 12 + 1)}`;
}

/** The months that have any page, newest first. */
export function monthsWithPages(days) {
  return [...new Set(days.filter((d) => hasText(d.mine) || hasText(d.partner)).map((d) => monthKey(d.dateIso)))].sort().reverse();
}

/**
 * A month in numbers and a few lines: how many pages each wrote, how many
 * days both did, the moods, and up to `lines` "happy" lines from each.
 */
export function monthSummary(days, key, lines = 3) {
  const inMonth = days.filter((d) => monthKey(d.dateIso) === key).sort((a, b) => (a.dateIso < b.dateIso ? -1 : 1));
  const moods = Object.fromEntries(MOODS.map((m) => [m, 0]));
  let mine = 0;
  let partner = 0;
  let both = 0;
  const myLines = [];
  const partnerLines = [];
  for (const d of inMonth) {
    const a = hasText(d.mine);
    const b = hasText(d.partner);
    if (a) mine++;
    if (b) partner++;
    if (a && b) both++;
    if (d.mine?.mood && moods[d.mine.mood] !== undefined) moods[d.mine.mood]++;
    if (a && d.mine.happy && myLines.length < lines) myLines.push({ dateIso: d.dateIso, text: d.mine.happy });
    if (b && d.partner.happy && partnerLines.length < lines) partnerLines.push({ dateIso: d.dateIso, text: d.partner.happy });
  }
  return { key, mine, partner, both, moods, myLines, partnerLines };
}

/**
 * Days whose words contain `query` (case-insensitive), newest first, each
 * with a short snippet around the first match.
 */
export function searchDays(days, query, limit = 50) {
  const q = String(query || "").trim().toLowerCase();
  if (q.length < 1) return [];
  const out = [];
  const sorted = [...days].sort((a, b) => (a.dateIso < b.dateIso ? 1 : -1));
  for (const d of sorted) {
    let hit = null;
    for (const [who, page] of [["mine", d.mine], ["partner", d.partner]]) {
      if (!page) continue;
      for (const f of FIELDS) {
        const text = String(page[f] || "");
        const i = text.toLowerCase().indexOf(q);
        if (i >= 0) {
          const start = Math.max(0, i - 24);
          const end = Math.min(text.length, i + q.length + 40);
          hit = { who, snippet: (start > 0 ? "…" : "") + text.slice(start, end) + (end < text.length ? "…" : "") };
          break;
        }
      }
      if (hit) break;
    }
    if (hit) out.push({ dateIso: d.dateIso, ...hit });
    if (out.length >= limit) break;
  }
  return out;
}

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/\n/g, "<br>");

/**
 * "Our book": every page from oldest to newest as printable HTML.
 * labels: { title, subtitle, me, partner, prompt, happy, mind, next }
 * dateText(dateIso) formats the date in the reader's language.
 */
export function bookHtml(days, labels, dateText) {
  const sorted = [...days].filter((d) => hasText(d.mine) || hasText(d.partner)).sort((a, b) => (a.dateIso < b.dateIso ? -1 : 1));
  const side = (name, page) => {
    if (!hasText(page)) return "";
    const rows = [
      ["promptAnswer", labels.prompt],
      ["happy", labels.happy],
      ["mind", labels.mind],
      ["next", labels.next],
    ]
      .filter(([f]) => String(page[f] || "").trim())
      .map(([f, label]) => `<p><span class="tag">${esc(label)}</span><br>${esc(page[f])}</p>`)
      .join("");
    return `<div class="side"><h3>${esc(name)}</h3>${rows}</div>`;
  };
  const pages = sorted
    .map((d) => {
      const prompt = d.mine?.prompt || d.partner?.prompt || "";
      return `<section><h2>${esc(dateText(d.dateIso))}</h2>${prompt ? `<p class="prompt">${esc(prompt)}</p>` : ""}${side(labels.me, d.mine)}${side(labels.partner, d.partner)}</section>`;
    })
    .join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
body{font-family:-apple-system,"Hiragino Sans","Noto Sans",sans-serif;color:#4A4036;margin:0;padding:28px;background:#FAF4E7}
.cover{text-align:center;padding:120px 0 80px;page-break-after:always}
.cover h1{font-size:38px;margin:0 0 10px;color:#C2708B}.cover p{color:#8C8172;font-size:15px}
section{page-break-inside:avoid;margin:0 0 26px;padding:18px 20px;background:#fff;border:1px solid #EADFCB;border-radius:14px}
h2{font-size:15px;color:#C2708B;margin:0 0 6px}.prompt{font-size:17px;font-weight:600;margin:0 0 10px}
h3{font-size:13px;color:#8C8172;margin:12px 0 4px}p{font-size:14px;line-height:1.55;margin:0 0 8px}
.tag{font-size:11px;letter-spacing:1px;color:#8C8172}
</style></head><body><div class="cover"><h1>${esc(labels.title)}</h1><p>${esc(labels.subtitle)}</p></div>${pages}</body></html>`;
}
