import { useEffect, useMemo, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { MapPin, Sun, Moon, Cloud, CloudSun, CloudMoon, CloudRain, CloudSnow, CloudHail, CloudFog, CloudLightning } from "lucide-react-native";
import { C, fonts } from "../lib/theme";
import { useApp } from "../lib/appState";
import { diffLabel, zoneParts, zoneWorks } from "../lib/clocks";
import { fetchWeather, formatTemp, temperatureUnit, weatherKind, zonePlace, zoneTime } from "../lib/partnerWeather";

const SKY = { thunder: CloudLightning, snow: CloudSnow, sleet: CloudHail, rain: CloudRain, fog: CloudFog, cloudy: Cloud, partly: CloudSun, partlyNight: CloudMoon, clear: Sun, clearNight: Moon };

/* Home: what time it is for the partner, and the weather where they are
   (build 66). Shown only when the two of you are in different time zones —
   that is when "what are they doing now?" is a real question, and when the
   zone's city says something about where they are. */
export default function PartnerNowCard() {
  const { t, lang, me, mode, isDemo, partnerName } = useApp();
  const partnerZone = me?.partnerTimeZone;
  const myZone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
    } catch {
      return null;
    }
  }, []);
  const show = mode === "pair" && !!me?.pairId && !isDemo && zoneWorks(partnerZone) && partnerZone !== myZone;
  const place = useMemo(() => (show ? zonePlace(partnerZone) : null), [show, partnerZone]);

  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!show) return undefined;
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, [show]);

  const [weather, setWeather] = useState(null);
  // Refetched when the half hour turns, which the cache makes a no-op until then.
  const slot = Math.floor(now / (30 * 60 * 1000));
  useEffect(() => {
    if (!place) return undefined;
    let live = true;
    fetchWeather(place).then((w) => {
      if (live) setWeather(w);
    });
    return () => {
      live = false;
    };
  }, [place, slot]);

  if (!show) return null;

  let theirs;
  let delta = null;
  try {
    theirs = zoneParts(now, partnerZone);
    if (myZone && zoneWorks(myZone)) delta = theirs.offset - zoneParts(now, myZone).offset;
  } catch {
    return null;
  }
  const time = zoneTime(now, partnerZone, lang);
  const diff = delta === null ? "" : delta === 0 ? t.wgClocksSame : t.wgClocksDiff.replace("{d}", diffLabel(delta));
  const Sky = weather ? SKY[weatherKind(weather.symbol, theirs.hour)] : null;
  const temp = weather ? formatTemp(weather.temp, temperatureUnit()) : "";

  return (
    <View style={styles.card} accessible accessibilityLabel={[t.nwLabel.replace("{n}", partnerName), time, temp, place?.city].filter(Boolean).join(", ")}>
      <Text style={styles.label}>{t.nwLabel.replace("{n}", partnerName)}</Text>
      <View style={styles.row}>
        <Text style={styles.time} numberOfLines={1}>
          {time}
        </Text>
        {!!temp && (
          <View style={styles.sky}>
            {!!Sky && <Sky size={22} color={C.pinkText} strokeWidth={2} />}
            <Text style={styles.weather} numberOfLines={1}>
              {temp}
            </Text>
          </View>
        )}
      </View>
      <View style={styles.metaRow}>
        {!!place && (
          <View style={styles.place}>
            <MapPin size={13} color={C.inkSoft} />
            <Text style={styles.meta} numberOfLines={1}>
              {t.nwNear.replace("{c}", place.city)}
            </Text>
          </View>
        )}
        {!!diff && <Text style={styles.meta}>{diff}</Text>}
      </View>
      {!!weather && <Text style={styles.credit}>{t.nwCredit}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 18, borderWidth: 1, borderColor: C.cardBorder, gap: 4 },
  label: { fontFamily: fonts.bodyExtraBold, fontSize: 12.5, color: C.pinkText, letterSpacing: 0.3 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  time: { flexShrink: 1, fontFamily: fonts.bodyExtraBold, fontSize: 26, color: C.ink },
  sky: { flexDirection: "row", alignItems: "center", gap: 6 },
  weather: { fontFamily: fonts.bodyExtraBold, fontSize: 20, color: C.ink },
  metaRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 2 },
  place: { flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1 },
  meta: { fontFamily: fonts.bodyBold, fontSize: 13, color: C.inkSoft },
  credit: { fontFamily: fonts.bodyRegular, fontSize: 10.5, color: C.inkSoft, opacity: 0.8, marginTop: 2 },
});
