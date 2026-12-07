import AsyncStorage from "@react-native-async-storage/async-storage";

/* Finished games, kept on this phone so they can be looked at again later
   (app/play/history.js). Live games save the room as it ended (answers,
   story, drawings) plus the two names; the one-phone portrait saves its two
   drawings. Newest first, capped so drawings can't fill the storage. */

const KEY = "futari_play_history";
const MAX = 60;

export async function getHistory() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((x) => x && typeof x.id === "string" && x.kind) : [];
  } catch {
    return [];
  }
}

/** Adds (or replaces, by id) one finished game. Never throws. */
export async function addHistory(record) {
  try {
    const list = await getHistory();
    const next = [{ ...record, at: record.at || Date.now() }, ...list.filter((x) => x.id !== record.id)].slice(0, MAX);
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage full or unavailable: the game itself is unaffected.
  }
}

export async function removeHistory(id) {
  try {
    const list = await getHistory();
    await AsyncStorage.setItem(KEY, JSON.stringify(list.filter((x) => x.id !== id)));
  } catch {
    // Nothing to do.
  }
}

/** The parts of a finished Live room worth keeping (no tokens are in it). */
export function liveRecord(st, names) {
  return {
    id: `live_${st.code}`,
    type: "live",
    kind: st.kind,
    at: Date.now(),
    names,
    st: {
      kind: st.kind,
      lang: st.lang,
      role: st.role,
      items: st.items,
      mine: st.mine || {},
      theirs: st.theirs || {},
      rounds: st.rounds,
      story: st.story,
      myName: names.me,
      partnerName: names.them,
    },
  };
}
