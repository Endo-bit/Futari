import { getCalendars, getLocales } from "expo-localization";

/* Mainland China, where Google sign-in can't be reached without a VPN: there
   the sign-in sheet leads with Apple and email. Judged from the phone's region
   or its time zone (a Chinese-language phone in Taiwan or Singapore keeps the
   usual order). Hong Kong and Macau reach Google, so they are left out. */
const CN_ZONES = new Set(["Asia/Shanghai", "Asia/Urumqi", "Asia/Chongqing", "Asia/Harbin", "Asia/Kashgar", "PRC"]);

export function inMainlandChina() {
  try {
    if (getLocales()?.[0]?.regionCode === "CN") return true;
    return CN_ZONES.has(getCalendars()?.[0]?.timeZone || "");
  } catch {
    return false;
  }
}
