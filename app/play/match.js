import { useCallback, useState } from "react";
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import PlayShell, { PlayButton, playStyles } from "../../components/play/PlayShell";
import { C, fonts } from "../../lib/theme";
import { useApp } from "../../lib/appState";
import { getMatches } from "../../lib/play/store";
import { LOCALE_TAGS } from "../../lib/i18n";

/* Every game link sent from this phone, newest first. Each opens its result
   screen (/play/link), which checks whether the partner has answered. */

const TITLE_KEY = { thisorthat: "plMatchName", whomore: "gWhoName", memory: "plMemoryName", lovetype: "plTypeName", future: "gFutureName" };

export default function SentGames() {
  const router = useRouter();
  const { t, lang } = useApp();
  const [list, setList] = useState(null);

  useFocusEffect(
    useCallback(() => {
      getMatches().then((l) => setList(l.filter((m) => m && m.code && TITLE_KEY[m.kind])));
    }, [])
  );

  const fmt = (ms) => {
    try {
      return new Date(ms).toLocaleDateString(LOCALE_TAGS[lang] || "en-US", { month: "short", day: "numeric" });
    } catch {
      return "";
    }
  };

  return (
    <PlayShell title={t.sentTitle} footer={list && !list.length ? <PlayButton label={t.plSwipeName} onPress={() => router.replace("/play/swipe")} /> : null}>
      {!list ? (
        <ActivityIndicator color={C.pinkText} />
      ) : !list.length ? (
        <Text style={playStyles.soft}>{t.sentEmpty}</Text>
      ) : (
        <View style={{ gap: 10 }}>
          {list.map((m) => (
            <Pressable key={m.code} onPress={() => router.push({ pathname: "/play/link", params: { code: m.code } })} style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]} accessibilityRole="button">
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{t[TITLE_KEY[m.kind]]}</Text>
                <Text style={styles.date}>{fmt(m.createdAt)}</Text>
              </View>
              <Text style={[styles.badge, m.answered ? styles.badgeDone : styles.badgeWait]}>{m.answered ? t.sentDone : t.sentWaiting}</Text>
              <ChevronRight size={18} color={C.inkSoft} />
            </Pressable>
          ))}
        </View>
      )}
    </PlayShell>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.cardBorder, paddingVertical: 13, paddingHorizontal: 14 },
  name: { fontFamily: fonts.bodyExtraBold, fontSize: 16, color: C.ink },
  date: { fontFamily: fonts.bodyRegular, fontSize: 13.5, color: C.inkSoft, marginTop: 2 },
  badge: { fontFamily: fonts.bodyExtraBold, fontSize: 12.5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: "hidden" },
  badgeDone: { backgroundColor: C.pinkDeep, color: "#fff" },
  badgeWait: { backgroundColor: "#EFE7DA", color: C.inkSoft },
});
