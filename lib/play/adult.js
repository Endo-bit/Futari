import { useCallback, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useApp } from "../appState";

/* 18+ mode: off unless the person says they are 18 or older. Stored on this
   phone only; every game that has grown-up cards reads it through this hook,
   and listeners keep screens that are already open in step.

   From 1.1.3 (build 65) it is a Premium feature: games read useEffectiveAdult,
   which is on only while the pair has Premium or the trial. The stored choice
   is kept, so it comes back on its own after subscribing again. */

const KEY = "futari_adult_mode";
const listeners = new Set();
let cached = null;

export async function getAdultMode() {
  if (cached !== null) return cached;
  try {
    cached = (await AsyncStorage.getItem(KEY)) === "1";
  } catch {
    cached = false;
  }
  return cached;
}

export async function setAdultMode(on) {
  cached = !!on;
  listeners.forEach((fn) => fn(cached));
  try {
    await AsyncStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    // Not persisted; still on for this session.
  }
}

export function useAdultMode() {
  const [adult, setAdult] = useState(cached ?? false);
  useEffect(() => {
    getAdultMode().then(setAdult);
    listeners.add(setAdult);
    return () => listeners.delete(setAdult);
  }, []);
  const set = useCallback((on) => setAdultMode(on), []);
  return [adult, set];
}

/** What the games use: the 18+ choice, but only with Premium or during the trial. */
export function useEffectiveAdult() {
  const [adult] = useAdultMode();
  const { entitled } = useApp();
  return adult && !!entitled;
}
