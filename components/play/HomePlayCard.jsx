import { View, Text, Pressable, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { Dices, ChevronRight } from "lucide-react-native";
import { C, fonts } from "../../lib/theme";
import { useApp } from "../../lib/appState";
import { useGameInbox } from "../../lib/play/inbox";

/* The way back into the games once signed in: one quiet row on Home. When
   the partner has sent a game that's still unplayed, it says so and opens it. */
export default function HomePlayCard() {
  const router = useRouter();
  const { t, partnerName } = useApp();
  const { list } = useGameInbox();
  const unplayed = (list || []).filter((g) => !g.answered).length;
  return (
    <Pressable
      onPress={() => router.push(unplayed ? "/play/inbox" : "/play")}
      style={({ pressed }) => [styles.card, unplayed > 0 && styles.cardNew, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
    >
      <View style={styles.icon}>
        <Dices size={18} color={C.pinkText} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{unplayed ? t.sgHomeTitle.replace("{n}", partnerName) : t.plHubTitle}</Text>
        <Text style={styles.body}>{unplayed ? t.sgInboxNew.replace("{c}", String(unplayed)) : t.plHubSub}</Text>
      </View>
      <ChevronRight size={18} color={C.inkSoft} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.cardBorder, padding: 14 },
  cardNew: { borderColor: C.pinkDeep, borderWidth: 1.5 },
  icon: { width: 38, height: 38, borderRadius: 12, backgroundColor: C.pink, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: fonts.bodyExtraBold, fontSize: 15.5, color: C.ink },
  body: { fontFamily: fonts.bodyRegular, fontSize: 14, lineHeight: 19, color: C.inkSoft, marginTop: 1 },
});
