/* The games' server calls: shareable links (answered in a browser) and Live
   rooms (two phones at once). Neither needs an account — a link's random code,
   and a room's per-player token, are the only keys — so they use plain fetch
   rather than the signed-in client in ../api.js. */

const BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL || "https://futari-nine.vercel.app";
const TIMEOUT_MS = 12000;

async function call(path, { method = "GET", body } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP_${res.status}`);
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export function shareUrl(code) {
  return `${BASE_URL}/p/${code}`;
}

/* ── Links ─────────────────────────────────────────────────── */

/** → { code, ownerToken } */
export function createPlayLink({ kind, lang, pushToken, ...rest }) {
  return call("/api/play/match", { method: "POST", body: { kind, lang, pushToken: pushToken || null, ...rest } });
}

/** { kind, answered, …result } */
export function getPlayLink(code) {
  return call(`/api/play/match/${encodeURIComponent(code)}`);
}

/** The partner's side: the cards to answer (and the result once answered). */
export function getPlayToAnswer(code) {
  return call(`/api/play/match/${encodeURIComponent(code)}?view=play`);
}

/** The partner's answers: { answers } or, for a memory quiz, { picks }. */
export function answerPlayLink(code, payload) {
  return call(`/api/play/match/${encodeURIComponent(code)}/answer`, { method: "POST", body: payload });
}

export function judgePlayLink(code, ownerToken, marks) {
  return call(`/api/play/match/${encodeURIComponent(code)}/judge`, { method: "POST", body: { ownerToken, marks } });
}

/* ── Live rooms ────────────────────────────────────────────── */

// `name` is the player's first name, shown on the results instead of "you".
export const liveCreate = (kind, lang, adult, name) => call("/api/live", { method: "POST", body: { kind, lang, adult, name: name || null } });
export const liveJoin = (code, token, name) => call(`/api/live/${encodeURIComponent(code)}/join`, { method: "POST", body: { token, name: name || null } });
export const liveState = (code, token) => call(`/api/live/${encodeURIComponent(code)}?token=${encodeURIComponent(token)}`);
export const liveStart = (code, token) => call(`/api/live/${encodeURIComponent(code)}/start`, { method: "POST", body: { token } });
export const liveEnd = (code, token) => call(`/api/live/${encodeURIComponent(code)}/end`, { method: "POST", body: { token } });
export const liveAnswer = (code, token, index, value) =>
  call(`/api/live/${encodeURIComponent(code)}/answer`, { method: "POST", body: { token, index, value } });
