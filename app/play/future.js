import { useState } from "react";
import { View, Text, Pressable, TextInput, StyleSheet } from "react-native";
import PlayShell, { playStyles } from "../../components/play/PlayShell";
import SendButtons from "../../components/play/SendButtons";
import { C, fonts } from "../../lib/theme";
import { useApp } from "../../lib/appState";
import { bank } from "../../lib/play/banks";
import { cardText, pickCards } from "../../lib/play/rules";
import { useSendGame } from "../../lib/play/useSendGame";

/* "Us, in the future": three prompts, a prediction for each, sealed until a
   day one, three or five years from now. Paired, it goes to the partner in
   Futari; otherwise as a link. Both open on the same day (in /play/link). */

const YEARS = [1, 3, 5];
const DAY = 864e5;

export default function FutureGame() {
  const { t, lang } = useApp();
  const game = useSendGame();
  const b = bank(lang);
  const [cards] = useState(() => pickCards({ size: b.future.length, count: 3 }));
  const [texts, setTexts] = useState(["", "", ""]);
  const [years, setYears] = useState(1);
  const ready = texts.every((x) => x.trim());
  // openAt is fixed when the button is pressed (built fresh on every render).
  const payload = { kind: "future", lang, cards, answers: texts.map((x) => x.trim()), openAt: Date.now() + years * 365 * DAY, message: t.fuShareMsg };

  const yearLabel = { 1: t.fu1y, 3: t.fu3y, 5: t.fu5y };

  return (
    <PlayShell
      title={t.gFutureName}
      howto="future"
      sub={t.fuWrite}
      footer={<SendButtons game={game} payload={payload} disabled={!ready} t={t} linkLabel={t.fuSend} />}
    >
      {cards.map((id, k) => (
        <View key={id} style={[playStyles.card, { gap: 8 }]}>
          <Text style={styles.q}>{cardText(b, "future", id)}</Text>
          <TextInput
            value={texts[k]}
            onChangeText={(v) => setTexts((arr) => arr.map((x, i) => (i === k ? v.slice(0, 200) : x)))}
            placeholder="…"
            placeholderTextColor={C.inkSoft}
            multiline
            style={styles.input}
          />
        </View>
      ))}
      <Text style={playStyles.kicker}>{t.fuWhen}</Text>
      <View style={styles.years}>
        {YEARS.map((y) => (
          <Pressable key={y} onPress={() => setYears(y)} style={[styles.year, years === y && styles.yearOn]} accessibilityRole="button" accessibilityState={{ selected: years === y }}>
            <Text style={[styles.yearLabel, years === y && { color: "#fff" }]}>{yearLabel[y]}</Text>
          </Pressable>
        ))}
      </View>
    </PlayShell>
  );
}

const styles = StyleSheet.create({
  q: { fontFamily: fonts.bodyExtraBold, fontSize: 16, lineHeight: 22, color: C.ink },
  input: { minHeight: 64, fontFamily: fonts.bodyRegular, fontSize: 16, lineHeight: 22, color: C.ink, borderWidth: 1, borderColor: C.cardBorder, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: "#FFFDF9", textAlignVertical: "top" },
  years: { flexDirection: "row", gap: 8, marginTop: -6 },
  year: { flex: 1, paddingVertical: 11, borderRadius: 999, borderWidth: 1.5, borderColor: C.pinkDeep, alignItems: "center", backgroundColor: C.card },
  yearOn: { backgroundColor: C.pinkDeep },
  yearLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 15, color: C.pinkText },
});
