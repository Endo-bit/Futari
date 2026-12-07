import { useState } from "react";
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { Gift, Check, ChevronRight } from "lucide-react-native";
import { useRouter } from "expo-router";
import PlayShell, { PlayButton, playStyles } from "../../components/play/PlayShell";
import { C, fonts } from "../../lib/theme";
import { useApp } from "../../lib/appState";
import { shareUrl } from "../../lib/play/api";
import { useGameInbox, GAME_TITLE_KEY } from "../../lib/play/inbox";
import { LOCALE_TAGS } from "../../lib/i18n";
import { track } from "../../lib/analytics";
import { EV } from "../../lib/events";

/* Games from your partner. Each opens on its page inside the app (an in-app
   browser sheet), where you answer; your partner sees the result in theirs. */

export default function GameInbox() {
  const { t, lang, partnerName } = useApp();
  const router = useRouter();
  const { list, reload } = useGameInbox();
  const [opening, setOpening] = useState(null);

  const open = async (g) => {
    if (opening) return;
    setOpening(g.id);
    track(EV.GAME_OPENED, { game: g.kind, from: "inbox" });
    try {
      await WebBrowser.openBrowserAsync(shareUrl(g.code), {
        presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
        controlsColor: C.pinkText,
      });
    } catch {
      // No browser available: nothing else to do.
    } finally {
      setOpening(null);
      reload();
    }
  };

  const fmt = (ms) => {
    try {
      return new Date(ms).toLocaleDateString(LOCALE_TAGS[lang] || "en-US", { month: "short", day: "numeric" });
    } catch {
      return "";
    }
  };

  return (
    <PlayShell title={t.sgInboxTitle.replace("{n}", partnerName)}>
      {list === null && <ActivityIndicator color={C.pinkText} />}
      {list && !list.length && (
        <>
          <Text style={playStyles.soft}>{t.sgInboxEmpty.replace("{n}", partnerName)}</Text>
          <PlayButton label={t.sgInboxEmptyCta.replace("{n}", partnerName)} onPress={() => router.replace("/play")} />
        </>
      )}
      {(list || []).map((g) => (
        <Pressable key={g.id} onPress={() => open(g)} style={({ pressed }) => [styles.row, !g.answered && styles.rowNew, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <View style={[styles.icon, g.answered && { backgroundColor: "#E7EFE2" }]}>
            {g.answered ? <Check size={20} color="#5E8152" /> : <Gift size={20} color={C.pinkText} />}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{t[GAME_TITLE_KEY[g.kind]] || ""}</Text>
            <Text style={styles.sub}>
              {fmt(g.createdAt)} · {g.answered ? t.sgPlayed : t.sgNew}
            </Text>
          </View>
          {opening === g.id ? <ActivityIndicator color={C.pinkText} /> : <ChevronRight size={20} color={C.inkSoft} />}
        </Pressable>
      ))}
    </PlayShell>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.cardBorder, paddingVertical: 14, paddingHorizontal: 14 },
  rowNew: { borderColor: C.pinkDeep, borderWidth: 1.5 },
  icon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: C.pink },
  name: { fontFamily: fonts.bodyExtraBold, fontSize: 16.5, color: C.ink },
  sub: { fontFamily: fonts.bodyRegular, fontSize: 14, color: C.inkSoft, marginTop: 2 },
});
