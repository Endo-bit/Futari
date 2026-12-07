import { useEffect, useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ChevronDown, ChevronUp, HelpCircle } from "lucide-react-native";
import { C, fonts } from "../../lib/theme";
import { useApp } from "../../lib/appState";
import { howToLines } from "../../lib/play/howtoText";

/* "How to play" for one game: open the first time that game is opened, a
   one-line toggle after that. `id` is a game id from lib/play/howtoText. */

const KEY = "futari_howto_seen";

export default function HowTo({ id }) {
  const { t, lang } = useApp();
  const lines = howToLines(lang, id);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!lines.length) return undefined;
    let alive = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        const seen = raw ? JSON.parse(raw) : {};
        if (!alive) return;
        if (!seen || !seen[id]) {
          setOpen(true);
          await AsyncStorage.setItem(KEY, JSON.stringify({ ...(seen || {}), [id]: 1 }));
        }
      } catch {
        // Storage unavailable: stay folded, the toggle still works.
      }
    })();
    return () => {
      alive = false;
    };
  }, [id]); // eslint-disable-line

  if (!lines.length) return null;
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <View style={styles.box}>
      <Pressable onPress={() => setOpen((o) => !o)} style={styles.head} hitSlop={6} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <HelpCircle size={16} color={C.pinkText} />
        <Text style={styles.label}>{t.howToTitle}</Text>
        <Chevron size={16} color={C.pinkText} />
      </Pressable>
      {open && (
        <View style={styles.list}>
          {lines.map((line, i) => (
            <View key={i} style={styles.item}>
              <Text style={styles.num}>{i + 1}</Text>
              <Text style={styles.text}>{line}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: "#FFFDF9", borderRadius: 16, borderWidth: 1, borderColor: C.cardBorder, paddingHorizontal: 14, paddingVertical: 10, gap: 8 },
  head: { flexDirection: "row", alignItems: "center", gap: 6 },
  label: { flex: 1, fontFamily: fonts.bodyExtraBold, fontSize: 14, color: C.pinkText },
  list: { gap: 6, paddingBottom: 2 },
  item: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  num: { width: 20, height: 20, borderRadius: 10, overflow: "hidden", backgroundColor: C.pink, textAlign: "center", lineHeight: 20, fontFamily: fonts.bodyExtraBold, fontSize: 12, color: C.pinkText },
  text: { flex: 1, fontFamily: fonts.bodyRegular, fontSize: 14.5, lineHeight: 21, color: C.ink },
});
