/* Game rules shared by the app and the server (the backend keeps a byte-for-
   byte copy as lib/playRules.js — change both). Pure functions only.

   Card ids: an item's index in its bank list; 18+ items are offset by ADULT,
   so a single number says both which list and which item. */

export const ADULT = 1000;

/** The text of card `id` from a bank list pair (e.g. "thisOrThat"). */
export function cardText(bank, list, id) {
  const n = Number(id);
  if (n >= ADULT) return bank[`${list}Adult`]?.[n - ADULT] ?? "";
  return bank[list]?.[n] ?? "";
}

export const isAdultCard = (id) => Number(id) >= ADULT;

/** Pick `count` distinct card ids from a list (plus its 18+ list when allowed),
    avoiding `recent` ids while there are enough others. `rand` returns [0,1). */
export function pickCards({ size, adultSize = 0, count, adult = false, recent = [], rand = Math.random }) {
  const pool = [];
  for (let i = 0; i < size; i++) pool.push(i);
  if (adult) for (let i = 0; i < adultSize; i++) pool.push(ADULT + i);
  const recentSet = new Set(recent.map(Number));
  const fresh = pool.filter((id) => !recentSet.has(id));
  const source = fresh.length >= count ? fresh : pool;
  const copy = [...source];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

/** Percentage of positions where two answer lists agree (ignoring unanswered). */
export function agreePercent(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return 0;
  let both = 0;
  let same = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    if (a[i] === null || a[i] === undefined || b[i] === null || b[i] === undefined) continue;
    both++;
    if (a[i] === b[i]) same++;
  }
  return both ? Math.round((same / both) * 100) : 0;
}

/* "Who's more likely…": each person taps "me" (0) or "you" (1). To compare,
   turn that into who they mean: the creator/host is person 0, the partner 1. */
export function whoAbsolute(answers, isSecondPerson) {
  return (answers || []).map((v) => (v === 0 || v === 1 ? (isSecondPerson ? 1 - v : v) : null));
}

export function whoMorePercent(firstAnswers, secondAnswers) {
  return agreePercent(whoAbsolute(firstAnswers, false), whoAbsolute(secondAnswers, true));
}

/* Love types: how close two people's answers are, lifted when their types are
   each other's best match. */
export function loveTypePercent(answersA, answersB, typeA, typeB, matchOf) {
  const base = agreePercent(answersA, answersB);
  let pct = Math.round(40 + base * 0.6);
  if (typeA && typeB && (matchOf?.[typeA] === typeB || matchOf?.[typeB] === typeA)) pct = Math.max(pct, 92);
  else if (typeA && typeA === typeB) pct = Math.max(pct, 85);
  return Math.min(100, pct);
}

/* Sync word: the same word counts as a match, ignoring case, spaces and a few
   punctuation marks. */
export function normWord(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[\s　.,!?。、！？「」"'’]/g, "")
    .normalize("NFKC");
}

export function syncMatches(a, b) {
  const n = Math.min((a || []).length, (b || []).length);
  let m = 0;
  for (let i = 0; i < n; i++) if (normWord(a[i]) && normWord(a[i]) === normWord(b[i])) m++;
  return m;
}

/** Words both wrote in "60 seconds of what I love about you" style lists. */
export function sharedWords(a, b) {
  const set = new Set((a || []).map(normWord).filter(Boolean));
  return (b || []).filter((w) => set.has(normWord(w)));
}

/* Live rounds run on the server's clock: item i is open from
   startAt + i*seconds to startAt + (i+1)*seconds. */
export function liveIndexAt(startAt, seconds, now) {
  if (!startAt || now < startAt) return -1;
  return Math.floor((now - startAt) / (seconds * 1000));
}

export function liveEndsAt(startAt, seconds, count) {
  return startAt + seconds * 1000 * count;
}
