/* The partner's "now": their time to the minute and the weather where they are
   (build 66).

   All the app knows of where the partner is, is their time zone (sent by their
   app for the clocks widget). The weather is for that zone's main city — the
   tz database lists one per zone — so for someone in Asia/Tokyo it is Tokyo's
   weather. Nothing about either person's location is collected for this.

   Weather comes from MET Norway (api.met.no): free, allowed in commercial apps
   with credit (CC BY 4.0), no key. Their terms ask for an identifying
   User-Agent and no more than one request per place every so often, so each
   place is cached on the phone for 30 minutes. */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { ZONE_COORDS, ZONE_LINKS } from "./zoneCoords";

const CACHE_MS = 30 * 60 * 1000;
const UA = "Futari/1.1 (+https://futari-nine.vercel.app)";

/** { lat, lon, city } for an IANA zone, or null if it isn't a place (UTC, Etc/…). */
export function zonePlace(zone) {
  if (!zone || typeof zone !== "string") return null;
  const name = ZONE_COORDS[zone] ? zone : ZONE_LINKS[zone];
  const at = name && ZONE_COORDS[name];
  if (!at) return null;
  const city = name.split("/").pop().replace(/_/g, " ");
  return { lat: at[0], lon: at[1], city };
}

/**
 * MET Norway symbol code → a kind of sky the screen draws as an icon:
 * thunder, snow, sleet, rain, fog, cloudy, partly, clear — with "night" for
 * the partly / clear ones after dark.
 */
export function weatherKind(symbol, hour) {
  const s = String(symbol || "");
  const night = /_night$/.test(s) || (hour !== undefined && (hour < 6 || hour >= 19) && !/_day$/.test(s));
  if (s.includes("thunder")) return "thunder";
  if (s.includes("snow")) return "snow";
  if (s.includes("sleet")) return "sleet";
  if (s.includes("rain")) return "rain";
  if (s.startsWith("fog")) return "fog";
  if (s.startsWith("cloudy")) return "cloudy";
  if (s.startsWith("partlycloudy") || s.startsWith("fair")) return night ? "partlyNight" : "partly";
  if (s.startsWith("clearsky")) return night ? "clearNight" : "clear";
  return "";
}

/** "12°C" or "54°F". */
export function formatTemp(celsius, unit) {
  if (typeof celsius !== "number" || !Number.isFinite(celsius)) return "";
  return unit === "fahrenheit" ? `${Math.round((celsius * 9) / 5 + 32)}°F` : `${Math.round(celsius)}°C`;
}

/** The first forecast step of a locationforecast/2.0/compact response. */
export function readForecast(json) {
  const step = json?.properties?.timeseries?.[0];
  const temp = step?.data?.instant?.details?.air_temperature;
  const symbol =
    step?.data?.next_1_hours?.summary?.symbol_code || step?.data?.next_6_hours?.summary?.symbol_code || "";
  if (typeof temp !== "number") return null;
  return { temp, symbol };
}

/** The reader's temperature unit, from the phone's settings. */
export function temperatureUnit() {
  try {
    const { getLocales } = require("expo-localization");
    return getLocales()?.[0]?.temperatureUnit === "fahrenheit" ? "fahrenheit" : "celsius";
  } catch {
    return "celsius";
  }
}

/** { temp, symbol } for a place, from the cache when fresh. Null when it can't be had. */
export async function fetchWeather(place, now = Date.now()) {
  if (!place) return null;
  const key = `futari_weather_${place.lat}_${place.lon}`;
  try {
    const cached = JSON.parse((await AsyncStorage.getItem(key)) || "null");
    if (cached && now - cached.at < CACHE_MS && cached.value) return cached.value;
  } catch {}
  try {
    const res = await fetch(
      `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${place.lat}&lon=${place.lon}`,
      { headers: { "User-Agent": UA, Accept: "application/json" } }
    );
    if (!res.ok) return null;
    const value = readForecast(await res.json());
    if (value) AsyncStorage.setItem(key, JSON.stringify({ at: now, value })).catch(() => {});
    return value;
  } catch {
    return null;
  }
}

/** "23:14" / "11:14 PM" in the zone, in the reader's language. */
export function zoneTime(ms, zone, lang) {
  try {
    return new Intl.DateTimeFormat(lang || "en", { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(new Date(ms));
  } catch {
    return "";
  }
}
