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
 * "Our book": every page from oldest to newest, set like a bound notebook —
 * a cloth cover, a title page for each month, and for each day its date in
 * the margin, the day's question, the photos mounted with album corners under
 * that day's photo theme, and each person's words on ruled lines.
 *
 * Only the fonts every iPhone has are used, chosen per script so that
 * Chinese is never drawn with Japanese glyph shapes or the other way round.
 * No emoji and no decoration that would not be printed on paper.
 *
 * labels: { title, subtitle, me, partner, prompt, happy, mind, next,
 *           photoTheme, days ("{n}"), end, lang }
 * dateText(dateIso) formats the full date in the reader's language.
 * opts.photos: { [dateIso]: { mine, partner } } base64 JPEGs (optional).
 * opts.themeFor(dateIso): that day's photo theme (optional).
 */
export const BOOK_FONTS = {
  // Iowan Old Style is the iPhone's book face (Apple Books); CJK falls to each script's own Mincho/Song/Myeongjo.
  ja: '"Iowan Old Style","Hiragino Mincho ProN","Hiragino Mincho Pro",serif',
  zh: '"Iowan Old Style","Songti SC","STSongti-SC-Regular","PingFang SC",serif',
  ko: '"Iowan Old Style","AppleMyungjo","Apple SD Gothic Neo",serif',
  latin: '"Iowan Old Style","Palatino","Georgia",serif',
};

export function bookFont(lang) {
  return BOOK_FONTS[lang] || BOOK_FONTS.latin;
}

export function bookHtml(days, labels, dateText, opts = {}) {
  const photos = opts.photos || {};
  const themeFor = typeof opts.themeFor === "function" ? opts.themeFor : () => "";
  const lang = labels.lang || "en";
  const sorted = [...days].filter((d) => hasText(d.mine) || hasText(d.partner)).sort((a, b) => (a.dateIso < b.dateIso ? -1 : 1));
  const fmt = (iso, o) => {
    try {
      const [y, m, d] = iso.split("-").map(Number);
      return new Intl.DateTimeFormat(lang, { timeZone: "UTC", ...o }).format(new Date(Date.UTC(y, m - 1, d)));
    } catch {
      return iso;
    }
  };
  const isJpeg = (b) => typeof b === "string" && b.startsWith("/9j/");
  const print = (data, name) =>
    isJpeg(data)
      ? `<figure><div class="mount"><img src="data:image/jpeg;base64,${data}"><i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i></div><figcaption>${esc(name)}</figcaption></figure>`
      : "";
  const words = (name, page, cls) => {
    if (!hasText(page)) return "";
    const rows = [
      ["promptAnswer", labels.prompt],
      ["happy", labels.happy],
      ["mind", labels.mind],
      ["next", labels.next],
    ]
      .filter(([f]) => String(page[f] || "").trim())
      .map(([f, label]) => `<div class="field"><div class="label">${esc(label)}</div><p class="ruled">${esc(page[f])}</p></div>`)
      .join("");
    return `<div class="person ${cls}"><div class="name">${esc(name)}</div><div class="text">${rows}</div></div>`;
  };

  let lastMonth = "";
  const body = sorted
    .map((d) => {
      const month = d.dateIso.slice(0, 7);
      const opener =
        month !== lastMonth
          ? `<section class="month"><div class="year">${esc(fmt(d.dateIso, { year: "numeric" }))}</div><div class="mname">${esc(fmt(d.dateIso, { month: "long" }))}</div></section>`
          : "";
      lastMonth = month;
      const prompt = d.mine?.prompt || d.partner?.prompt || "";
      const pics = photos[d.dateIso] || {};
      const shots = [print(pics.mine, labels.me), print(pics.partner, labels.partner)].filter(Boolean);
      const theme = shots.length ? themeFor(d.dateIso) : "";
      return `${opener}<section class="day">
<div class="dateline"><span class="dnum">${Number(d.dateIso.slice(8, 10))}</span><span class="dtext">${esc(fmt(d.dateIso, { weekday: "long" }))}<br>${esc(dateText(d.dateIso))}</span></div>
${prompt ? `<div class="question"><div class="label">${esc(labels.prompt)}</div><div class="q">${esc(prompt)}</div></div>` : ""}
${shots.length ? `<div class="photos">${theme ? `<div class="label">${esc(labels.photoTheme)}</div><div class="theme">${esc(theme)}</div>` : ""}<div class="prints n${shots.length}">${shots.join("")}</div></div>` : ""}
${words(labels.me, d.mine, "me")}${words(labels.partner, d.partner, "you")}
</section>`;
    })
    .join("");

  const first = sorted[0]?.dateIso;
  const last = sorted[sorted.length - 1]?.dateIso;
  const long = { year: "numeric", month: "long", day: "numeric" };
  const range = first ? (first === last ? fmt(first, long) : `${fmt(first, long)} – ${fmt(last, long)}`) : "";
  const count = labels.days ? labels.days.replace("{n}", String(sorted.length)) : "";
  const serif = bookFont(lang);
  // CJK has no true italic: the browser would only slant the glyphs.
  const italic = ["ja", "zh", "ko"].includes(lang) ? "normal" : "italic";
  const sans = '"Avenir Next","Hiragino Sans","PingFang SC","Apple SD Gothic Neo",-apple-system,sans-serif';

  return `<!DOCTYPE html><html lang="${esc(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
@page{margin:0}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
html,body{margin:0;background:#FCFBF7}
body{font-family:${serif};color:#25283A;-webkit-font-smoothing:antialiased}
.label{font-family:${sans};font-size:11px;color:#8A8577;margin:0 0 3px}
.cover{height:780px;background:#7B3B4E;color:#F6EBDD;display:flex;flex-direction:column;justify-content:space-between;padding:96px 56px 72px;page-break-after:always}
.cover .frame{border-top:1px solid rgba(246,235,221,.55);padding-top:28px}
.cover h1{font-family:${serif};font-weight:400;font-size:46px;line-height:1.1;margin:0 0 14px}
.cover .sub{font-size:17px;font-style:${italic};margin:0;opacity:.9}
.cover .foot{border-top:1px solid rgba(246,235,221,.55);padding-top:14px;font-family:${sans};font-size:12px;line-height:1.7;opacity:.85}
.month{page-break-before:always;height:700px;display:flex;flex-direction:column;justify-content:center;padding:0 56px}
.month .year{font-family:${sans};font-size:13px;color:#8A8577}
.month .mname{font-size:52px;line-height:1.1;color:#7B3B4E;border-bottom:1px solid #D9D3C4;padding:6px 0 18px}
.day{page-break-before:always;padding:44px 40px 28px 40px;position:relative}
.day:before{content:"";position:absolute;top:0;bottom:0;left:92px;width:1px;background:#E8B9B9}
.dateline{display:flex;align-items:baseline;gap:22px;margin:0 0 26px}
.dnum{width:40px;text-align:right;font-size:34px;line-height:1;color:#7B3B4E}
.dtext{font-family:${sans};font-size:12px;line-height:1.5;color:#6E6A5E}
.question,.photos,.person{margin-left:64px}
.question{margin-bottom:24px}
.q{font-size:20px;line-height:1.45}
.photos{margin-bottom:26px;page-break-inside:avoid}
.theme{font-size:15px;font-style:${italic};margin:0 0 12px}
.prints{display:flex;gap:16px;align-items:flex-start}
figure{margin:0;flex:1}.n1 figure{flex:0 0 72%}
.mount{position:relative;padding:8px;background:#fff;border:1px solid #E6E1D5}
.mount img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover}
.c{position:absolute;width:16px;height:16px;background:#2E2F38}
.tl{top:-1px;left:-1px;clip-path:polygon(0 0,100% 0,0 100%)}.tr{top:-1px;right:-1px;clip-path:polygon(0 0,100% 0,100% 100%)}
.bl{bottom:-1px;left:-1px;clip-path:polygon(0 0,0 100%,100% 100%)}.br{bottom:-1px;right:-1px;clip-path:polygon(100% 0,100% 100%,0 100%)}
figcaption{font-family:${sans};font-size:11px;color:#8A8577;margin-top:6px}
.person{margin-bottom:22px}
.name{font-size:15px;font-style:${italic};color:#7B3B4E;margin:0 0 10px;padding-bottom:4px;border-bottom:1px solid #D9D3C4}
.you .name{color:#2F4E6E}
.field{margin-bottom:12px;page-break-inside:avoid}
.ruled{margin:0;font-size:15px;line-height:30px;background-image:linear-gradient(to bottom,transparent 29px,#D7E0EA 29px);background-size:100% 30px;overflow-wrap:anywhere}
.end{page-break-before:always;height:700px;display:flex;align-items:center;justify-content:center;font-size:18px;font-style:${italic};color:#6E6A5E}
</style></head><body>
<section class="cover"><div class="frame"><h1>${esc(labels.title)}</h1><p class="sub">${esc(labels.subtitle)}</p></div><div class="foot">${esc(range)}${range && count ? "<br>" : ""}${esc(count)}</div></section>
${body}
${labels.end ? `<section class="end">${esc(labels.end)}</section>` : ""}
</body></html>`;
}
