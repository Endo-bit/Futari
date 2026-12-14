import { useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { RefreshCw } from "lucide-react-native";
import PlayShell, { PlayButton, playStyles } from "../../components/play/PlayShell";
import { C, fonts } from "../../lib/theme";
import { useApp } from "../../lib/appState";
import { bank } from "../../lib/play/banks";
import { useEffectiveAdult } from "../../lib/play/adult";

/* Deep talk cards, on one phone: pick a level, flip a card, talk about it.
   The first half of the list is lighter, the second deeper; 18+ cards only
   appear with 18+ mode on. A card isn't repeated until the level runs out. */

function levelList(b, level) {
  const half = Math.ceil(b.deepTalk.length / 2);
  if (level === "adult") return b.deepTalkAdult || [];
  return level === "light" ? b.deepTalk.slice(0, half) : b.deepTalk.slice(half);
}

export default function DeepTalk() {
  const { t, lang } = useApp();
  const b = bank(lang);
  const adult = useEffectiveAdult();
  const [level, setLevel] = useState("light");
  const [card, setCard] = useState(null);
  const [seen, setSeen] = useState({ light: [], deep: [], adult: [] });

  const levels = [
    ["light", t.deepLight],
    ["deep", t.deepDeep],
    ...(adult ? [["adult", t.deepAdult]] : []),
  ];

  const next = (lv = level) => {
    const list = levelList(b, lv);
    if (!list.length) return;
    let used = seen[lv] || [];
    if (used.length >= list.length) used = [];
    const options = list.map((_, i) => i).filter((i) => !used.includes(i));
    const pick = options[Math.floor(Math.random() * options.length)];
    setSeen((s) => ({ ...s, [lv]: [...used, pick] }));
    setCard({ lv, i: pick });
  };

  const choose = (lv) => {
    setLevel(lv);
    next(lv);
  };

  const text = card ? levelList(b, card.lv)[card.i] : null;

  return (
    <PlayShell title={t.gDeepName} sub={t.gDeepDesc} howto="deep" footer={<PlayButton label={t.deepNext} onPress={() => next()} icon={<RefreshCw size={18} color="#fff" />} />}>
      <View style={styles.levels}>
        {levels.map(([lv, label]) => (
          <Pressable key={lv} onPress={() => choose(lv)} style={[styles.level, level === lv && styles.levelOn]} accessibilityRole="button" accessibilityState={{ selected: level === lv }}>
            <Text style={[styles.levelLabel, level === lv && { color: "#fff" }]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable onPress={() => next()} style={styles.card} accessibilityRole="button">
        {text ? <Text style={styles.q}>{text}</Text> : <Text style={styles.heart}>♡</Text>}
      </Pressable>
      {!text && <Text style={[playStyles.soft, { textAlign: "center" }]}>{t.deepNext}</Text>}
    </PlayShell>
  );
}

const styles = StyleSheet.create({
  levels: { flexDirection: "row", gap: 8 },
  level: { flex: 1, paddingVertical: 10, borderRadius: 999, borderWidth: 1.5, borderColor: C.pinkDeep, alignItems: "center", backgroundColor: C.card },
  levelOn: { backgroundColor: C.pinkDeep },
  levelLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 15, color: C.pinkText },
  card: { minHeight: 280, backgroundColor: C.card, borderRadius: 26, borderWidth: 1, borderColor: C.cardBorder, padding: 26, alignItems: "center", justifyContent: "center", shadowColor: "#785046", shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  q: { fontFamily: fonts.scriptSemiBold, fontSize: 30, lineHeight: 42, paddingHorizontal: 6, color: C.ink, textAlign: "center" },
  heart: { fontSize: 54, color: C.pinkText },
});
