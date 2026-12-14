import { useState } from "react";
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { BookOpen, Check, Lock } from "lucide-react-native";
import { C, fonts } from "../lib/theme";
import { useApp } from "../lib/appState";
import { PACK_IDS } from "../lib/packs";
import { track } from "../lib/analytics";
import { EV } from "../lib/events";

/* Settings: the theme of the shared diary's daily prompt (Premium, build 65+).
   The choice lives on the pair, so it changes the question for both partners
   from the next page that hasn't been written yet. */
export default function PromptPackCard() {
  const { t, me, api, refreshMe, entitled, showToast, promptPack } = useApp();
  const router = useRouter();
  const [busy, setBusy] = useState(null);
  if (!me?.pairId) return null;

  const options = [null, ...PACK_IDS];
  const choose = async (pack) => {
    if (busy !== null || pack === promptPack) return;
    if (pack && !entitled) {
      track(EV.PAYWALL_VIEWED, { source: "prompt_pack" });
      router.push("/paywall");
      return;
    }
    setBusy(pack || "none");
    try {
      await api.savePromptPack(pack);
      await refreshMe();
      track(EV.PROMPT_PACK_CHANGED, { pack: pack || "none" });
      showToast(t.pxPackSaved, "heart");
    } catch (err) {
      showToast(err?.message === "PREMIUM_REQUIRED" ? t.pxPackNotYet : t.plErrNet, "info");
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <BookOpen size={17} color={C.inkSoft} />
        <Text style={styles.heading}>{t.pxPackTitle}</Text>
      </View>
      <Text style={styles.hint}>{t.pxPackHint}</Text>
      <View style={{ gap: 7 }}>
        {options.map((p) => {
          const sel = (promptPack || null) === p;
          const lockedOpt = !!p && !entitled;
          return (
            <Pressable
              key={p || "none"}
              onPress={() => choose(p)}
              style={[styles.option, sel && styles.optionSel]}
              accessibilityRole="radio"
              accessibilityState={{ selected: sel }}
            >
              <View style={[styles.radio, sel && styles.radioOn]}>{sel && <Check size={11} color="#fff" />}</View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, sel && { color: C.pinkText }]}>{t.pxPackNames[p || "none"]}</Text>
                {!!t.pxPackDescs[p || "none"] && <Text style={styles.desc}>{t.pxPackDescs[p || "none"]}</Text>}
              </View>
              {busy === (p || "none") ? (
                <ActivityIndicator size="small" color={C.pinkText} />
              ) : lockedOpt ? (
                <Lock size={14} color={C.inkSoft} />
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: 20, borderWidth: 1, borderColor: C.cardBorder, padding: 18 },
  head: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 4 },
  heading: { fontFamily: fonts.bodyExtraBold, fontSize: 15.5, color: C.ink },
  hint: { fontFamily: fonts.bodyRegular, fontSize: 13, lineHeight: 19, color: C.inkSoft, marginBottom: 10 },
  option: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: C.cardBorder, backgroundColor: "#fff" },
  optionSel: { borderColor: C.pinkDeep, borderWidth: 1.5 },
  radio: { width: 18, height: 18, borderRadius: 999, borderWidth: 1.5, borderColor: C.cardBorder, alignItems: "center", justifyContent: "center" },
  radioOn: { backgroundColor: C.pinkDeep, borderColor: C.pinkDeep },
  label: { fontFamily: fonts.bodyExtraBold, fontSize: 14.5, color: C.ink },
  desc: { fontFamily: fonts.bodyRegular, fontSize: 12.5, lineHeight: 17, color: C.inkSoft, marginTop: 1 },
});
