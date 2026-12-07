import { View, Text, Pressable, StyleSheet } from "react-native";
import { Heart, Clover, Flame, BookOpen, Gamepad2, ChevronRight } from "lucide-react-native";
import { C, fonts, cardShadow } from "../lib/theme";

/* Under a saved page: the day's little gift (see lib/reward.js), then one
   obvious next thing to do, so saving never ends on a blank screen. */
export default function SaveReward({ t, reward, onPlay }) {
  if (!reward) return null;
  const { kind } = reward;
  const Icon = kind === "lucky" ? Clover : kind === "streak" ? Flame : kind === "memory" ? BookOpen : Heart;
  const iconColor = kind === "lucky" ? "#5E8A52" : C.pinkText;

  let title;
  let body = null;
  if (kind === "lucky") {
    title = t.rwLuckyTitle;
    body = t.rwLuckySub;
  } else if (kind === "memory") {
    title = t[reward.memory.key] || t.rwMemory;
    body = reward.memory.text;
  } else if (kind === "streak") {
    title = t.rwStreak.replace("{n}", String(reward.streak));
  } else if (kind === "hearts") {
    title = t.rwHearts.replace("{n}", String(reward.hearts));
  } else {
    title = reward.line;
  }

  return (
    <View style={{ gap: 10 }}>
      <View style={[styles.card, kind === "lucky" && styles.lucky]}>
        <Text style={styles.label}>{t.rwLabel}</Text>
        <View style={styles.row}>
          <View style={[styles.badge, kind === "lucky" && { backgroundColor: "#fff" }]}>
            <Icon size={20} color={iconColor} fill={kind === "hearts" || kind === "kind" ? C.pinkText : "none"} />
          </View>
          <Text style={styles.title}>{title}</Text>
        </View>
        {kind === "memory" && !!reward.memory.prompt && <Text style={styles.prompt}>{reward.memory.prompt}</Text>}
        {!!body && (
          <Text style={kind === "memory" ? styles.memory : styles.body} numberOfLines={kind === "memory" ? 5 : 3}>
            {body}
          </Text>
        )}
      </View>
      {!!onPlay && (
        <Pressable onPress={onPlay} style={styles.next} accessibilityRole="button">
          <Gamepad2 size={18} color={C.pinkText} />
          <Text style={styles.nextLabel} numberOfLines={2}>{t.rwPlay}</Text>
          <ChevronRight size={18} color={C.pinkText} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.cardBorder, borderRadius: 18, padding: 16, gap: 8, ...cardShadow },
  lucky: { backgroundColor: "#FFF6D8", borderColor: "#EBCB6B" },
  label: { fontFamily: fonts.bodyExtraBold, fontSize: 12, letterSpacing: 1.2, color: C.pinkText },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  badge: { width: 38, height: 38, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: C.pink },
  title: { flex: 1, fontFamily: fonts.bodyExtraBold, fontSize: 16, lineHeight: 23, color: C.ink },
  body: { fontFamily: fonts.bodyRegular, fontSize: 14.5, lineHeight: 21, color: C.inkSoft },
  prompt: { fontFamily: fonts.bodyBold, fontSize: 13.5, lineHeight: 19, color: C.inkSoft },
  memory: { fontFamily: fonts.bodyRegular, fontSize: 15, lineHeight: 23, color: C.ink },
  next: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 14, paddingHorizontal: 18, borderRadius: 999, borderWidth: 1.5, borderColor: C.pinkDeep, backgroundColor: C.card },
  nextLabel: { flex: 1, fontFamily: fonts.bodyExtraBold, fontSize: 15.5, color: C.pinkText },
});
