import { useState } from "react";
import { View, Text, TextInput, Pressable, StyleSheet } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useRouter } from "expo-router";
import { Copy, RefreshCw, Zap } from "lucide-react-native";
import PlayShell, { PlayButton, playStyles } from "../../components/play/PlayShell";
import { C, fonts } from "../../lib/theme";
import { useApp } from "../../lib/appState";

/* Word relay story: two people take turns adding a few words, passing the
   phone, and the story grows on the page. It can be copied at the end. */

const MAX_PARTS = 60;

export default function RelayStory() {
  const router = useRouter();
  const { t, showToast } = useApp();
  const [parts, setParts] = useState([]); // { p: 0|1, text }
  const [draft, setDraft] = useState("");
  const turn = parts.length % 2;
  const who = turn === 0 ? t.relayP1 : t.relayP2;

  const add = () => {
    const w = draft.trim();
    if (!w || parts.length >= MAX_PARTS) return;
    setParts((list) => [...list, { p: turn, text: w }]);
    setDraft("");
  };

  const copy = async () => {
    try {
      await Clipboard.setStringAsync(parts.map((x) => x.text).join(" "));
      showToast(`✓ ${t.relayCopy}`, "info");
    } catch {
      // Clipboard unavailable: nothing to do.
    }
  };

  return (
    <PlayShell
      title={t.gRelayName}
      sub={t.relayHint}
      howto={parts.length === 0 ? "relay" : null}
      footer={
        parts.length > 0 ? (
          <>
            <PlayButton label={t.relayCopy} onPress={copy} tone="ghost" icon={<Copy size={18} color={C.pinkText} />} />
          </>
        ) : (
          <PlayButton label={t.ptLive} onPress={() => router.push({ pathname: "/play/live", params: { kind: "relay" } })} tone="ghost" icon={<Zap size={18} color={C.pinkText} />} />
        )
      }
    >
      <View style={[playStyles.card, styles.story]}>
        <Text style={styles.storyText}>
          {parts.map((x, i) => (
            <Text key={i} style={x.p === 0 ? styles.p1 : styles.p2}>
              {i ? " " : ""}
              {x.text}
            </Text>
          ))}
          {!parts.length && <Text style={{ color: C.inkSoft }}>…</Text>}
        </Text>
      </View>
      <Text style={[playStyles.kicker, { color: turn === 0 ? C.pinkText : "#5E8152" }]}>{t.relayTurn.replace("{p}", who)}</Text>
      <View style={styles.addRow}>
        <TextInput
          value={draft}
          onChangeText={(v) => setDraft(v.slice(0, 60))}
          placeholder={t.relayPh}
          placeholderTextColor={C.inkSoft}
          style={styles.input}
          returnKeyType="done"
          blurOnSubmit={false}
          onSubmitEditing={add}
        />
        <Pressable onPress={add} style={[styles.addBtn, !draft.trim() && { opacity: 0.5 }]} accessibilityRole="button">
          <Text style={styles.addLabel}>{t.relayAdd}</Text>
        </Pressable>
      </View>
      {parts.length > 0 && (
        <Pressable onPress={() => setParts([])} style={styles.retry} hitSlop={8} accessibilityRole="button">
          <RefreshCw size={15} color={C.inkSoft} />
          <Text style={styles.retryLabel}>{t.plRetry}</Text>
        </Pressable>
      )}
    </PlayShell>
  );
}

const styles = StyleSheet.create({
  story: { minHeight: 180 },
  storyText: { fontFamily: fonts.bodyRegular, fontSize: 18, lineHeight: 30, color: C.ink },
  p1: { color: C.ink },
  p2: { color: "#5E8152" },
  addRow: { flexDirection: "row", gap: 8, alignItems: "center", marginTop: -6 },
  input: { flex: 1, fontFamily: fonts.bodyRegular, fontSize: 17, color: C.ink, borderWidth: 1, borderColor: C.cardBorder, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: "#FFFDF9" },
  addBtn: { backgroundColor: C.pinkDeep, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 12 },
  addLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 15, color: "#fff" },
  retry: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "center", paddingVertical: 8 },
  retryLabel: { fontFamily: fonts.bodyBold, fontSize: 15, color: C.inkSoft },
});
