import { useRef, useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { ArrowRightLeft } from "lucide-react-native";
import PlayShell, { PlayButton } from "../../components/play/PlayShell";
import { C, fonts } from "../../lib/theme";
import { useApp } from "../../lib/appState";
import { bank } from "../../lib/play/banks";
import { useEffectiveAdult } from "../../lib/play/adult";

/* Truth or dare for two, passed back and forth on one phone. 18+ truths and
   dares join the deck when that mode is on. Cards aren't repeated until the
   deck runs out. */

export default function TruthDare() {
  const { t, lang } = useApp();
  const b = bank(lang);
  const adult = useEffectiveAdult();
  const [card, setCard] = useState(null); // { kind, text }
  const used = useRef({ truth: [], dare: [] });

  const deck = (kind) => [...b[kind], ...(adult ? b[`${kind}Adult`] || [] : [])];

  const draw = (kind) => {
    const list = deck(kind);
    let seen = used.current[kind];
    if (seen.length >= list.length) seen = [];
    const options = list.map((_, i) => i).filter((i) => !seen.includes(i));
    const pick = options[Math.floor(Math.random() * options.length)];
    used.current[kind] = [...seen, pick];
    setCard({ kind, text: list[pick] });
  };

  if (card) {
    return (
      <PlayShell title={card.kind === "truth" ? t.tdTruth : t.tdDare} footer={<PlayButton label={t.tdNext} onPress={() => setCard(null)} icon={<ArrowRightLeft size={18} color="#fff" />} />}>
        <View style={[styles.card, card.kind === "dare" && styles.cardDare]}>
          <Text style={styles.q}>{card.text}</Text>
        </View>
      </PlayShell>
    );
  }

  return (
    <PlayShell title={t.gTdName} sub={t.tdPick} howto="truthdare">
      <View style={{ gap: 14, marginTop: 10 }}>
        <Pressable onPress={() => draw("truth")} style={({ pressed }) => [styles.pick, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <Text style={styles.pickLabel}>{t.tdTruth}</Text>
        </Pressable>
        <Pressable onPress={() => draw("dare")} style={({ pressed }) => [styles.pick, styles.pickDare, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <Text style={styles.pickLabel}>{t.tdDare}</Text>
        </Pressable>
      </View>
    </PlayShell>
  );
}

const styles = StyleSheet.create({
  pick: { minHeight: 130, borderRadius: 24, backgroundColor: C.pink, borderWidth: 1, borderColor: C.cardBorder, alignItems: "center", justifyContent: "center" },
  pickDare: { backgroundColor: "#E7EFE2" },
  pickLabel: { fontFamily: fonts.scriptBold, fontSize: 40, lineHeight: 52, paddingHorizontal: 10, color: C.ink },
  card: { minHeight: 280, backgroundColor: C.card, borderRadius: 26, borderWidth: 1.5, borderColor: C.pinkDeep, padding: 26, alignItems: "center", justifyContent: "center" },
  cardDare: { borderColor: "#9DB78F" },
  q: { fontFamily: fonts.scriptSemiBold, fontSize: 30, lineHeight: 42, paddingHorizontal: 6, color: C.ink, textAlign: "center" },
});
