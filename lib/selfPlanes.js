import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { addMonths } from "./play/logic";

/* Paper planes from the personal diary fly to your future self, not to your
   partner. They never leave the phone: a copy of the page is kept here and
   comes back as a plane on the chosen day (with a local notification that
   morning), landing in the same place partner planes do. */

const KEY = "futari_self_planes";
const NOTIF_PREFIX = "futari-selfplane-";

/** Which pages have had a plane thrown, per diary: the pair and solo pages of a day are separate. */
export const planeSentKey = (spaceId, dateIso) => `futari_plane_sent_${String(spaceId || "")}_${String(dateIso || "")}`;

function newId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

async function readAll() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((p) => p && p.id && p.landsAt) : [];
  } catch {
    return [];
  }
}

async function writeAll(list) {
  await AsyncStorage.setItem(KEY, JSON.stringify(list.slice(0, 200))).catch(() => {});
}

export function pageOf(entry) {
  if (!entry) return null;
  const page = {
    prompt: entry.prompt || "",
    promptAnswer: entry.promptAnswer || "",
    happy: entry.happy || "",
    mind: entry.mind || "",
    next: entry.next || "",
    mood: entry.mood || null,
  };
  return page.promptAnswer || page.happy || page.mind || page.next ? page : null;
}

/** Throw a page to the future. Resolves to the plane, or throws EMPTY_PAGE. */
export async function sendSelfPlane({ dateIso, spaceId, entry, months, t }) {
  const page = pageOf(entry);
  if (!page) throw new Error("EMPTY_PAGE");
  const lands = addMonths(new Date(), months);
  lands.setHours(9, 0, 0, 0);
  const plane = { id: newId(), dateIso, page, createdAt: new Date().toISOString(), landsAt: lands.toISOString(), openedAt: null };
  const list = await readAll();
  await writeAll([plane, ...list]);
  await AsyncStorage.setItem(planeSentKey(spaceId, dateIso), "1").catch(() => {});
  if (Platform.OS !== "web") {
    await Notifications.scheduleNotificationAsync({
      identifier: `${NOTIF_PREFIX}${plane.id}`,
      content: { title: "Futari", body: t.spLanded, data: { url: "futari://plane" } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: lands },
    }).catch(() => {});
  }
  return plane;
}

/** Planes from my past self that have landed and are still folded, oldest first. */
export async function landedSelfPlanes(now = Date.now()) {
  const list = await readAll();
  return list
    .filter((p) => !p.openedAt && new Date(p.landsAt).getTime() <= now)
    .sort((a, b) => new Date(a.landsAt) - new Date(b.landsAt));
}

export async function openSelfPlane(id) {
  const list = await readAll();
  const plane = list.find((p) => p.id === id);
  if (!plane) throw new Error("NOT_FOUND");
  await writeAll(list.map((p) => (p.id === id && !p.openedAt ? { ...p, openedAt: new Date().toISOString() } : p)));
  return { id, dateIso: plane.dateIso, page: plane.page, createdAt: plane.createdAt, self: true };
}
