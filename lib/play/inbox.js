import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useApp } from "../appState";

/* Games your partner sent you inside Futari (see lib/play/useSendGame). */

export const GAME_TITLE_KEY = { thisorthat: "plMatchName", whomore: "gWhoName", memory: "plMemoryName", lovetype: "plTypeName", future: "gFutureName" };

/** The list (null while loading), re-read whenever the screen comes into view. */
export function useGameInbox() {
  const { api, me, isDemo } = useApp();
  const can = !!me?.pairId && !isDemo && !!api?.gameInbox;
  const [list, setList] = useState(can ? null : []);

  const load = useCallback(async () => {
    if (!can) {
      setList([]);
      return;
    }
    try {
      const l = await api.gameInbox();
      setList(Array.isArray(l) ? l : []);
    } catch {
      setList((old) => old || []);
    }
  }, [can, api]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  return { list, reload: load, can };
}
