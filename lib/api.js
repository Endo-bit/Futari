import { useMemo } from "react";
import { useAuth } from "./auth";
import Constants from "expo-constants";

const BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL || "https://futari-nine.vercel.app";
/* Lets the server tell apps that understand the free plan (1.0.6+) from older
   ones, which still need a lapsed pair to be unpaired. */
const APP_VERSION = Constants.expoConfig?.version || "";

async function request(getToken, path, { method = "GET", body } = {}) {
  const token = await getToken();
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(APP_VERSION ? { "X-Futari-Version": APP_VERSION } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

/** Same function names/shapes as the web app's app/actions/*.js, backed by fetch instead of a direct server-action import. */
export function createApi(getToken) {
  return {
    getMe: () => request(getToken, "/api/me"),
    createInvite: () => request(getToken, "/api/pairing/invite", { method: "POST" }),
    cancelInvite: (code) => request(getToken, "/api/pairing/invite", { method: "DELETE", body: { code } }),
    redeemInvite: (code) => request(getToken, "/api/pairing/redeem", { method: "POST", body: { code } }),
    unpair: () => request(getToken, "/api/pairing/unpair", { method: "POST" }),
    saveStartDate: (startDate) => request(getToken, "/api/pairing/start-date", { method: "POST", body: { startDate } }),
    saveSharedGoal: (text) => request(getToken, "/api/pairing/goal", { method: "POST", body: { text } }),
    saveNextPlan: (text) => request(getToken, "/api/pairing/plan", { method: "POST", body: { text } }),

    listMyEntries: (spaceId) => request(getToken, `/api/entries?spaceId=${encodeURIComponent(spaceId)}`),
    saveEntry: (spaceId, dateIso, patch) =>
      request(getToken, "/api/entries", { method: "POST", body: { spaceId, dateIso, patch } }),
    getPairDay: (spaceId, dateIso) =>
      request(getToken, `/api/entries/${dateIso}?spaceId=${encodeURIComponent(spaceId)}`),
    revealDay: (spaceId, dateIso) =>
      request(getToken, `/api/entries/${dateIso}/reveal`, { method: "POST", body: { spaceId } }),
    submitResponse: (spaceId, dateIso, { reactions, reply }) =>
      request(getToken, `/api/entries/${dateIso}/response`, { method: "POST", body: { spaceId, reactions, reply } }),

    listSpecialDays: (spaceId) => request(getToken, `/api/special-days?spaceId=${encodeURIComponent(spaceId)}`),
    addSpecialDay: (spaceId, { title, date, icon }) =>
      request(getToken, "/api/special-days", { method: "POST", body: { spaceId, title, date, icon } }),
    removeSpecialDay: (spaceId, id) =>
      request(getToken, `/api/special-days?spaceId=${encodeURIComponent(spaceId)}&id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      }),

    exportMyData: (personalSpaceId, pairSpaceId) =>
      request(
        getToken,
        `/api/export?personalSpaceId=${encodeURIComponent(personalSpaceId)}${
          pairSpaceId ? `&pairSpaceId=${encodeURIComponent(pairSpaceId)}` : ""
        }`
      ),

    getNotificationPrefs: () => request(getToken, "/api/notifications/prefs"),
    saveNotificationPrefs: (prefs) => request(getToken, "/api/notifications/prefs", { method: "POST", body: prefs }),
    saveExpoPushToken: (token) =>
      request(getToken, "/api/notifications/push-token", { method: "POST", body: { token } }),
    saveUserLang: (lang) => request(getToken, "/api/notifications/lang", { method: "POST", body: { lang } }),

    deleteAccount: () => request(getToken, "/api/account", { method: "DELETE" }),

    // delayMonths: 0 (now), or 1 / 6 / 12 for a time-capsule plane (Premium, from build 65).
    sendPlane: (spaceId, dateIso, delayMonths = 0) =>
      request(getToken, "/api/planes", { method: "POST", body: { spaceId, dateIso, ...(delayMonths ? { delayMonths } : {}) } }),
    planeInbox: () => request(getToken, "/api/planes/inbox"),
    openPlane: (id) => request(getToken, `/api/planes/${encodeURIComponent(id)}/open`, { method: "POST" }),

    // Game links handed to the partner inside the app (see lib/play/useSendGame).
    sendGameToPartner: (code, ownerToken) => request(getToken, "/api/play/inbox", { method: "POST", body: { code, ownerToken } }),
    gameInbox: () => request(getToken, "/api/play/inbox"),
    // A Live room handed to the partner without a code (see app/play/live.js).
    sendLiveInvite: (code, token) => request(getToken, "/api/live/invite", { method: "POST", body: { code, token } }),
    liveInvite: () => request(getToken, "/api/live/invite"),

    // A photo on a page (build 65+). `data` is base64 JPEG without the data: prefix.
    savePhoto: (spaceId, dateIso, data) => request(getToken, "/api/photos", { method: "POST", body: { spaceId, dateIso, data } }),
    getPhotos: (spaceId, dateIso) =>
      request(getToken, `/api/photos?spaceId=${encodeURIComponent(spaceId)}&dateIso=${encodeURIComponent(dateIso)}`),
    deletePhoto: (spaceId, dateIso) =>
      request(getToken, `/api/photos?spaceId=${encodeURIComponent(spaceId)}&dateIso=${encodeURIComponent(dateIso)}`, { method: "DELETE" }),

    // Every day of the shared diary, both sides where opened (the look-back screen).
    listPairDays: (spaceId) => request(getToken, `/api/lookback?spaceId=${encodeURIComponent(spaceId)}`),
    // The pair's themed prompt pack, or null for the everyday prompts (Premium).
    savePromptPack: (pack) => request(getToken, "/api/pairing/pack", { method: "POST", body: { pack: pack || null } }),

    getGentlerSuggestions: (text, lang) =>
      request(getToken, "/api/mind/gentler", { method: "POST", body: { text, lang } }),
  };
}

/** `const api = useApi()` inside any screen — mirrors importing app/actions/*.js on the web. */
export function useApi() {
  const { getToken } = useAuth();
  return useMemo(() => createApi(getToken), [getToken]);
}
