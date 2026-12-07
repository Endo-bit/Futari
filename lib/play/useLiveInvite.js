import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { useApp } from "../appState";

/* A Live room the paired partner just opened for us (they never have to send
   a code). Checked when the screen comes into view and every few seconds
   while it stays in view and `active` is true. `null` when there is none. */

const EVERY_MS = 4000;

export function useLiveInvite(active = true) {
  const { api, me, isDemo } = useApp();
  const can = !!me?.pairId && !isDemo && !!api?.liveInvite;
  const [invite, setInvite] = useState(null);

  const check = useCallback(async () => {
    if (!can) return;
    try {
      const r = await api.liveInvite();
      setInvite(r?.invite && typeof r.invite.code === "string" ? r.invite : null);
    } catch {
      // Offline: keep whatever we had.
    }
  }, [can, api]);

  useFocusEffect(
    useCallback(() => {
      if (!can || !active) return undefined;
      check();
      let timer = setInterval(check, EVERY_MS);
      const sub = AppState.addEventListener("change", (s) => {
        clearInterval(timer);
        if (s === "active") {
          check();
          timer = setInterval(check, EVERY_MS);
        }
      });
      return () => {
        clearInterval(timer);
        sub.remove();
      };
    }, [can, active, check])
  );

  useEffect(() => {
    if (!can) setInvite(null);
  }, [can]);

  return { invite, clear: () => setInvite(null), can };
}
