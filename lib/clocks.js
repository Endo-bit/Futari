/* "Our two clocks" for the widget (build 65+): what hour it is for each of
   you, and how far apart you are. Pure, so it can be tested on its own.

   The widget can't run a clock of its own (it only shows what the app wrote),
   so it shows the HOUR, not the minute, and the app writes a timeline entry
   for every moment either hour changes over the next day and a half. Showing
   minutes would mean an entry per minute; a wrong minute would be worse than
   none. Time zones with :30 / :45 offsets and daylight-saving changes are
   handled because every entry is worked out for its own moment. */

const STEP_MS = 15 * 60 * 1000;

/** Hour (0-23) and minutes-from-UTC offset in `timeZone` at instant `ms`. Throws on an unknown zone. */
export function zoneParts(ms, timeZone) {
  const opts = {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  };
  const fmt = new Intl.DateTimeFormat("en-US", opts);
  const parts = {};
  if (typeof fmt.formatToParts === "function") {
    for (const p of fmt.formatToParts(new Date(ms))) parts[p.type] = p.value;
  } else {
    // Some JS engines lack formatToParts: "12/14/2026, 23:40" in en-US.
    const m = /(\d+)\/(\d+)\/(\d+),?\s+(\d+):(\d+)/.exec(fmt.format(new Date(ms)));
    if (!m) throw new Error("UNPARSEABLE_TIME");
    Object.assign(parts, { month: m[1], day: m[2], year: m[3], hour: m[4], minute: m[5] });
  }
  if (!parts.year || !parts.hour) throw new Error("UNPARSEABLE_TIME");
  const hour = Number(parts.hour) % 24;
  const asUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), hour, Number(parts.minute));
  const offset = Math.round((asUtc - Math.floor(ms / 60000) * 60000) / 60000);
  if (!Number.isFinite(offset) || !Number.isFinite(hour)) throw new Error("UNPARSEABLE_TIME");
  return { hour, offset };
}

/** Whether this device can work out times in that zone. */
export function zoneWorks(timeZone) {
  if (!timeZone || typeof timeZone !== "string") return false;
  try {
    zoneParts(Date.now(), timeZone);
    return true;
  } catch {
    return false;
  }
}

/** "3 PM", "15時台", "15 Uhr"… — the hour, in the reader's language. */
export function hourLabel(hour, lang) {
  const h12 = hour % 12 || 12;
  switch (lang) {
    case "ja":
      return `${hour}時台`;
    case "zh":
      return `${hour}点多`;
    case "ko":
      return `${hour}시대`;
    case "de":
      return `${hour} Uhr`;
    case "fr":
      return `${hour} h`;
    case "es":
      return `las ${hour} h`;
    case "it":
      return `le ${hour}`;
    case "pt":
      return `${hour}h`;
    case "id":
      return `pukul ${hour}`;
    default:
      return `${h12} ${hour < 12 ? "AM" : "PM"}`;
  }
}

/** ☀️ day, 🌇 evening, 🌙 night — at a glance, whether they're awake. */
export function dayPart(hour) {
  if (hour >= 6 && hour < 17) return "☀️";
  if (hour >= 17 && hour < 22) return "🌇";
  return "🌙";
}

/** "8", "5.5", "0" — hours between the two zones. */
export function diffLabel(minutes) {
  const h = Math.abs(minutes) / 60;
  return Number.isInteger(h) ? String(h) : String(Math.round(h * 100) / 100);
}

/**
 * Widget props for one moment. strings: { label, me, diff, same } where
 * diff has {d}; me is how "you" is written.
 */
export function clockProps({ ms, myZone, partnerZone, lang, partnerName, strings }) {
  const mine = zoneParts(ms, myZone);
  const theirs = zoneParts(ms, partnerZone);
  const delta = theirs.offset - mine.offset;
  return {
    label: strings.label,
    title: `${dayPart(theirs.hour)} ${partnerName} · ${hourLabel(theirs.hour, lang)}`,
    body: `${dayPart(mine.hour)} ${strings.me} · ${hourLabel(mine.hour, lang)}\n${delta === 0 ? strings.same : strings.diff.replace("{d}", diffLabel(delta))}`,
    value: "",
    unit: "",
    image: "",
  };
}

/**
 * Timeline entries from `now` for `hours` hours: one now, then one at every
 * 15-minute mark where what the widget shows changes. Returns
 * [{ date, props }]. Throws if a zone is unknown (the caller falls back).
 */
export function clockTimeline({ now, myZone, partnerZone, lang, partnerName, strings, hours = 36 }) {
  const entries = [];
  let lastKey = null;
  const start = Math.floor(now / STEP_MS) * STEP_MS;
  for (let ms = start; ms <= now + hours * 3600e3; ms += STEP_MS) {
    const at = Math.max(ms, now);
    const props = clockProps({ ms: at, myZone, partnerZone, lang, partnerName, strings });
    const key = `${props.title}|${props.body}`;
    if (key !== lastKey) {
      entries.push({ date: new Date(at), props });
      lastKey = key;
    }
  }
  return entries;
}
