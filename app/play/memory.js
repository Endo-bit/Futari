import { useState } from "react";
import { View, Text, Pressable, TextInput, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { Send, Shuffle } from "lucide-react-native";
import PlayShell, { PlayButton, playStyles } from "../../components/play/PlayShell";
import { C, fonts } from "../../lib/theme";
import { useApp } from "../../lib/appState";
import { playContent } from "../../lib/play/content";
import { sendPlayLink } from "../../lib/play/links";

/* "How well do you know me?": choose how many questions (1–5), use the
   suggested ones or write your own, and for each choose multiple choice
   (right answer + two decoys) or a typed answer that you mark yourself once
   your partner has answered. Sent as a link; the result opens in /play/link. */

const COUNTS = [1, 2, 3, 4, 5];

function pickQuestions(bank, n, avoid = []) {
  const idx = bank.map((_, i) => i).filter((i) => !avoid.includes(i));
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx.slice(0, n);
}

// A suggested question is kept as its index (so it follows the app language,
// which may load after this screen); typing over it makes it the person's own.
const blank = (src) => ({ src, custom: null, mode: "choice", right: "", w1: "", w2: "" });

export default function MemoryQuiz() {
  const router = useRouter();
  const { t, lang, showToast } = useApp();
  const bank = playContent(lang).memoryBank;
  const [count, setCount] = useState(3);
  const [items, setItems] = useState(() => pickQuestions(bank, 5).map((i) => blank(i)));
  const [busy, setBusy] = useState(false);

  const qOf = (it) => (it.custom !== null ? it.custom : bank[it.src] ?? "");
  const shown = items.slice(0, count);
  const set = (k, field, value) => setItems((list) => list.map((it, i) => (i === k ? { ...it, [field]: value } : it)));
  const reroll = (k) => {
    const used = items.map((it) => it.src);
    const [next] = pickQuestions(bank, 1, used);
    if (next === undefined) return;
    setItems((list) => list.map((it, i) => (i === k ? { ...it, src: next, custom: null } : it)));
  };

  const valid = (it) => {
    const q = qOf(it).trim();
    const right = it.right.trim();
    if (!q || !right) return false;
    if (it.mode === "text") return true;
    const vals = [right, it.w1.trim(), it.w2.trim()];
    return vals.every(Boolean) && new Set(vals.map((v) => v.toLowerCase())).size === 3;
  };
  const ready = shown.every(valid);

  const send = async () => {
    if (!ready || busy) return;
    setBusy(true);
    try {
      const quiz = shown.map((it) =>
        it.mode === "text"
          ? { q: qOf(it).trim(), mode: "text", right: it.right.trim() }
          : { q: qOf(it).trim(), mode: "choice", right: it.right.trim(), wrong: [it.w1.trim(), it.w2.trim()] }
      );
      const code = await sendPlayLink({ kind: "memory", lang, quiz, message: t.plMemShareMsg });
      router.push({ pathname: "/play/link", params: { code } });
    } catch {
      showToast(t.plErrNet, "info");
    } finally {
      setBusy(false);
    }
  };

  return (
    <PlayShell
      title={t.plMemoryName}
      footer={<PlayButton label={t.plMemMake} onPress={send} disabled={!ready || busy} icon={<Send size={18} color={ready && !busy ? "#fff" : C.inkSoft} />} />}
    >
      <Text style={playStyles.kicker}>{t.memCount}</Text>
      <View style={styles.counts}>
        {COUNTS.map((n) => (
          <Pressable key={n} onPress={() => setCount(n)} style={[styles.count, count === n && styles.countOn]} accessibilityRole="button" accessibilityState={{ selected: count === n }}>
            <Text style={[styles.countLabel, count === n && { color: "#fff" }]}>{n}</Text>
          </Pressable>
        ))}
      </View>

      {shown.map((it, k) => (
        <View key={k} style={[playStyles.card, { gap: 10 }]}>
          <View style={styles.qRow}>
            <Text style={styles.num}>{k + 1}</Text>
            <TextInput
              value={qOf(it)}
              onChangeText={(v) => set(k, "custom", v.slice(0, 80))}
              placeholder={t.memCustomPh}
              placeholderTextColor={C.inkSoft}
              multiline
              style={styles.qInput}
            />
            <Pressable onPress={() => reroll(k)} hitSlop={10} accessibilityRole="button" accessibilityLabel="shuffle">
              <Shuffle size={18} color={C.inkSoft} />
            </Pressable>
          </View>
          <View style={styles.modes}>
            {[
              ["choice", t.memModeChoice],
              ["text", t.memModeText],
            ].map(([m, label]) => (
              <Pressable key={m} onPress={() => set(k, "mode", m)} style={[styles.mode, it.mode === m && styles.modeOn]} accessibilityRole="button">
                <Text style={[styles.modeLabel, it.mode === m && { color: "#fff" }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput value={it.right} onChangeText={(v) => set(k, "right", v.slice(0, 60))} placeholder={t.plMemRight} placeholderTextColor={C.inkSoft} style={[styles.input, styles.inputRight]} />
          {it.mode === "choice" && (
            <>
              <TextInput value={it.w1} onChangeText={(v) => set(k, "w1", v.slice(0, 60))} placeholder={t.plMemWrong1} placeholderTextColor={C.inkSoft} style={styles.input} />
              <TextInput value={it.w2} onChangeText={(v) => set(k, "w2", v.slice(0, 60))} placeholder={t.plMemWrong2} placeholderTextColor={C.inkSoft} style={styles.input} />
            </>
          )}
        </View>
      ))}

    </PlayShell>
  );
}

const styles = StyleSheet.create({
  counts: { flexDirection: "row", gap: 8, marginTop: -6 },
  count: { flex: 1, paddingVertical: 10, borderRadius: 999, borderWidth: 1.5, borderColor: C.pinkDeep, alignItems: "center", backgroundColor: C.card },
  countOn: { backgroundColor: C.pinkDeep },
  countLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 16, color: C.pinkText },
  qRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  num: { fontFamily: fonts.scriptBold, fontSize: 26, lineHeight: 32, paddingRight: 4, color: C.pinkText },
  qInput: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 22, color: C.ink, paddingTop: 4, paddingBottom: 4 },
  modes: { flexDirection: "row", gap: 8 },
  mode: { flex: 1, paddingVertical: 8, borderRadius: 999, borderWidth: 1.2, borderColor: C.cardBorder, alignItems: "center" },
  modeOn: { backgroundColor: C.pinkDeep, borderColor: C.pinkDeep },
  modeLabel: { fontFamily: fonts.bodyBold, fontSize: 14, color: C.inkSoft },
  input: { fontFamily: fonts.bodyRegular, fontSize: 16, color: C.ink, borderWidth: 1, borderColor: C.cardBorder, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: "#FFFDF9" },
  inputRight: { borderColor: C.pinkDeep },
});
