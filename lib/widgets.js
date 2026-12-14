import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { fromIso, isoOf } from "./format";
import { promptFor, quizFor } from "./dailyContent";
import { sdCountdown, sdTitle } from "../components/SdBanner";
import { clockTimeline, zoneWorks } from "./clocks";

/* What the Home/Lock Screen widget shows is the user's choice, made in Settings and
   remembered on the device. The widget extension itself holds no logic — this module
   renders the chosen mode into plain strings and pushes them across, so the widget
   always speaks the app's current language and never has to fetch anything. */

export const WIDGET_MODE_KEY = "futari_widget_mode";
export const WIDGET_SPECIAL_DAY_KEY = "futari_widget_special_day";

export const WIDGET_MODES = ["partnerNext", "prompt", "quiz", "daysTogether", "anniversary", "clocks", "memory", "portrait"];
const PLANE_TEXT_KEY = "futari_widget_plane_text";
export const DEFAULT_WIDGET_MODE = "prompt";

/* The last thing sync did, surfaced in Settings. A widget that renders blank
   gives no clue whether the app failed to register it, failed to write a
   timeline, or wrote one the extension never read — this makes that visible
   from inside the app rather than only from a device log. */
let lastStatus = { state: "idle", detail: "", at: null };
const statusListeners = new Set();

function setStatus(state, detail) {
  lastStatus = { state, detail: detail || "", at: Date.now() };
  statusListeners.forEach((fn) => {
    try {
      fn(lastStatus);
    } catch {}
  });
}

export function getWidgetStatus() {
  return lastStatus;
}

export function subscribeWidgetStatus(fn) {
  statusListeners.add(fn);
  fn(lastStatus);
  return () => statusListeners.delete(fn);
}

/** The widget is iOS-only; on anything else every call here is a no-op. */
function loadWidget() {
  if (Platform.OS !== "ios") {
    setStatus("unavailable", "not iOS");
    return null;
  }
  try {
    const w = require("../widgets/FutariWidget").default;
    if (!w) {
      setStatus("unavailable", "module has no default export");
      return null;
    }
    return w;
  } catch (err) {
    // No development build yet (Expo Go), or the extension isn't in this binary.
    const msg = err?.message || String(err);
    console.warn("[widget] not available:", msg);
    setStatus("unavailable", msg);
    return null;
  }
}

export async function getWidgetMode() {
  const saved = await AsyncStorage.getItem(WIDGET_MODE_KEY).catch(() => null);
  return WIDGET_MODES.includes(saved) ? saved : DEFAULT_WIDGET_MODE;
}

export async function setWidgetMode(mode) {
  await AsyncStorage.setItem(WIDGET_MODE_KEY, mode).catch(() => {});
}

export async function getWidgetSpecialDayId() {
  return AsyncStorage.getItem(WIDGET_SPECIAL_DAY_KEY).catch(() => null);
}

export async function setWidgetSpecialDayId(id) {
  if (id) await AsyncStorage.setItem(WIDGET_SPECIAL_DAY_KEY, id).catch(() => {});
  else await AsyncStorage.removeItem(WIDGET_SPECIAL_DAY_KEY).catch(() => {});
}

function daysBetween(fromIsoDate, toIsoDate) {
  const a = fromIso(fromIsoDate);
  const b = fromIso(toIsoDate);
  return Math.round((b - a) / 86400000);
}

/**
 * Turns the chosen mode into the four strings the widget draws.
 * Pure — every branch returns a complete set, so a missing input degrades into a
 * gentle "nothing here yet" line rather than a blank widget.
 */
/* "A page from back then": the page written exactly a year, six months, a
   month or a week before the given day — the first of those that exists. */
const AGO = [
  { key: "wgAgo1y", months: 12 },
  { key: "wgAgo6m", months: 6 },
  { key: "wgAgo1m", months: 1 },
  { key: "wgAgo1w", days: 7 },
];

export function pageFromBackThen(entries, todayIso) {
  if (!entries) return null;
  for (const a of AGO) {
    const d = fromIso(todayIso);
    if (a.months) {
      const day = d.getDate();
      d.setMonth(d.getMonth() - a.months);
      if (d.getDate() !== day) return pageFromBackThenSkip(entries, todayIso, a);
    } else d.setDate(d.getDate() - a.days);
    const e = entries[isoOf(d)];
    const text = e && (e.promptAnswer || e.happy || e.next || e.mind);
    if (text) return { key: a.key, dateIso: isoOf(d), prompt: e.prompt || "", text };
  }
  return null;
}

// 31 March minus a month has no matching day; that slot simply has no page.
function pageFromBackThenSkip(entries, todayIso, skipped) {
  const rest = AGO.slice(AGO.indexOf(skipped) + 1);
  for (const a of rest) {
    const d = fromIso(todayIso);
    if (a.months) {
      const day = d.getDate();
      d.setMonth(d.getMonth() - a.months);
      if (d.getDate() !== day) continue;
    } else d.setDate(d.getDate() - a.days);
    const e = entries[isoOf(d)];
    const text = e && (e.promptAnswer || e.happy || e.next || e.mind);
    if (text) return { key: a.key, dateIso: isoOf(d), prompt: e.prompt || "", text };
  }
  return null;
}

export function buildWidgetProps({ mode, t, todayIso, entry, entries, pairToday, me, appMode, specialDays, specialDayId, partnerName, portrait }) {
  const empty = { label: "Futari", title: t.widgetEmpty, body: "", value: "", unit: "", image: "" };

  switch (mode) {
    case "partnerNext": {
      const text = pairToday?.partner?.next || me?.nextPlan || "";
      return {
        label: t.widgetLabelPartnerNext.replace("{n}", partnerName),
        title: text || t.widgetEmptyPartnerNext.replace("{n}", partnerName),
        body: "",
        value: "",
        unit: "",
      };
    }

    case "prompt": {
      return {
        label: t.widgetLabelPrompt,
        title: promptFor(t, appMode, todayIso, entry),
        body: entry?.promptAnswer || "",
        value: "",
        unit: "",
      };
    }

    case "quiz": {
      return {
        label: t.widgetLabelQuiz,
        title: quizFor(t, todayIso, pairToday?.mine),
        body: "",
        value: "",
        unit: "",
      };
    }

    case "daysTogether": {
      if (!me?.startDate) return { ...empty, label: t.widgetLabelDaysTogether, title: t.widgetEmptyStartDate };
      return {
        label: t.widgetLabelDaysTogether,
        title: "",
        body: "",
        value: String(daysBetween(me.startDate, todayIso)),
        unit: t.widgetDaysUnit,
      };
    }

    case "anniversary": {
      const sd = specialDays?.find((s) => s.id === specialDayId) || specialDays?.[0];
      if (!sd) return { ...empty, label: t.widgetLabelAnniversary, title: t.widgetEmptySpecialDay };
      const n = sdCountdown(sd, todayIso);
      return {
        label: sdTitle(sd, t),
        title: n === 0 ? t.todayWord : "",
        body: "",
        value: n === 0 ? "" : String(n),
        unit: t.widgetDaysLeftUnit,
      };
    }

    case "portrait": {
      // A drawing from the 10-second portrait game, saved to the shared folder.
      if (!portrait?.uri) return { ...empty, label: t.gPortraitName, title: t.wgPortraitEmpty };
      return { label: portrait.label || t.gPortraitName, title: "", body: "", value: "", unit: "", image: portrait.uri };
    }

    case "clocks": {
      // The timeline itself is built in syncWidget (clockTimeline); this is
      // only what shows when it can't be (no partner, or no time zone yet).
      if (!me?.pairId) return { ...empty, label: t.wgClocksLabel, title: t.notPaired || t.widgetEmpty };
      return { ...empty, label: t.wgClocksLabel, title: t.wgClocksNoZone.replace("{n}", partnerName) };
    }

    case "memory": {
      const page = pageFromBackThen(entries, todayIso);
      if (!page) return { label: t.wgAgo1m || "Futari", title: t.wgMemoryEmpty, body: "", value: "", unit: "" };
      return { label: t[page.key], title: page.text, body: page.prompt, value: "", unit: "" };
    }

    default:
      return empty;
  }
}

/**
 * Pushes the current content to the widget. Safe to call often — WidgetKit
 * coalesces reloads, and every failure path is swallowed so a widget problem can
 * never take the app down with it.
 */
/** A paper plane from the partner is waiting: it sits on the widget until opened. */
export function planeProps(text, fromName) {
  return { label: text.label, title: text.title.replace("{n}", fromName || "♡"), body: text.body, value: "", unit: "", image: "" };
}

/** The device's own time zone, or null. */
export function deviceTimeZone() {
  try {
    const z = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return zoneWorks(z) ? z : null;
  } catch {
    return null;
  }
}

/** The entries for the clocks mode, or null when they can't be worked out. */
function clockEntries(context) {
  const { me, t, lang, partnerName } = context;
  if (!me?.pairId) return null;
  const myZone = deviceTimeZone();
  const partnerZone = me?.partnerTimeZone;
  if (!myZone || !zoneWorks(partnerZone)) return null;
  try {
    return clockTimeline({
      now: Date.now(),
      myZone,
      partnerZone,
      lang: lang || "en",
      partnerName: partnerName || "♡",
      strings: { label: t.wgClocksLabel, me: t.wgClocksMe, diff: t.wgClocksDiff, same: t.wgClocksSame },
    });
  } catch {
    return null;
  }
}

export async function syncWidget(context) {
  const widget = loadWidget();
  if (!widget) return;
  try {
    const mode = context.mode || (await getWidgetMode());
    const specialDayId = context.specialDayId !== undefined ? context.specialDayId : await getWidgetSpecialDayId();
    const t = context.t;
    // Kept for the background task, which has no React tree to read copy from.
    const planeText = { label: t.wgPlaneLabel, title: t.wgPlaneTitle, body: t.wgPlaneBody };
    AsyncStorage.setItem(PLANE_TEXT_KEY, JSON.stringify(planeText)).catch(() => {});

    const props = buildWidgetProps({ ...context, mode, specialDayId });
    let timeline;
    if (context.planeFrom) {
      timeline = [{ date: new Date(), props: planeProps(planeText, context.planeFrom) }];
    } else if (mode === "clocks") {
      timeline = clockEntries(context) || [{ date: new Date(), props }];
    } else {
      // A single entry for now, plus one at tomorrow's midnight so day counters and
      // the daily prompt roll over on their own even if the app is never opened.
      const tomorrow = fromIso(context.todayIso);
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowIso = isoOf(tomorrow);
      timeline = [
        { date: new Date(), props },
        { date: tomorrow, props: buildWidgetProps({ ...context, mode, specialDayId, todayIso: tomorrowIso, entry: null }) },
      ];
    }
    widget.updateTimeline(timeline);

    // Read it straight back. updateTimeline throwing is not the only way this
    // fails: if the app group is not actually shared, the native write is
    // silently dropped and the extension has nothing to render.
    let confirmed = 0;
    try {
      confirmed = (await widget.getTimeline()).length;
    } catch {}
    if (confirmed > 0) {
      setStatus("ok", `${context.planeFrom ? "plane" : mode} · ${confirmed} entries · ${timeline[0].props.label}`);
    } else {
      setStatus("error", "timeline written but read back empty (app group not shared?)");
    }
  } catch (err) {
    const msg = err?.message || String(err);
    console.warn("[widget] sync failed:", msg);
    setStatus("error", msg);
  }
}

/**
 * From the background push task: a plane just landed, so put it on the widget
 * now, without the app's React tree. Uses the copy the app last cached; if
 * there is none yet (never synced), it leaves the widget alone.
 */
export async function showPlaneOnWidget(fromName) {
  const widget = loadWidget();
  if (!widget) return false;
  try {
    const raw = await AsyncStorage.getItem(PLANE_TEXT_KEY);
    const text = raw ? JSON.parse(raw) : null;
    if (!text?.label || !text?.title) return false;
    widget.updateTimeline([{ date: new Date(), props: planeProps(text, fromName) }]);
    return true;
  } catch {
    return false;
  }
}
