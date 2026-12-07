import { pageFromBackThen } from "./widgets";

/* What saving a page gives back. Never the same thing two days running in a
   way you can count on: usually a kind line, sometimes a page you wrote
   months ago, sometimes your streak, now and then a shower of hearts, and
   rarely a "lucky page" sticker. Which one is decided by the day (and the
   space), so it doesn't change if the screen re-renders or the app reopens. */

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * @returns {{ kind: "lucky"|"memory"|"streak"|"hearts"|"kind", hearts: number, line?: string, memory?: object, streak?: number }}
 */
export function pickReward({ t, todayIso, spaceId, entries, streak }) {
  const seed = hash(`${spaceId || "none"}:${todayIso}`);
  const roll = seed % 100;
  const hearts = 3 + (Math.floor(seed / 100) % 10); // 3–12, a different handful each day
  const lines = Array.isArray(t.rwKind) && t.rwKind.length ? t.rwKind : [t.savedToast];
  const kindLine = lines[Math.floor(seed / 1000) % lines.length];

  if (roll < 6) return { kind: "lucky", hearts: 24 };
  const memory = roll < 36 ? pageFromBackThen(entries, todayIso) : null;
  if (memory) return { kind: "memory", hearts, memory };
  if (roll < 52 && streak >= 2) return { kind: "streak", hearts, streak };
  if (roll < 68) return { kind: "hearts", hearts: hearts * 2 };
  return { kind: "kind", hearts, line: kindLine };
}
