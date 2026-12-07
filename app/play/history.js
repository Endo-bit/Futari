import { useCallback, useState } from "react";
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { ChevronRight, Zap, Timer, MessageCircle, Heart, Pencil, Smile, PenLine, Trash2, Inbox } from "lucide-react-native";
import PlayShell, { PlayButton, playStyles } from "../../components/play/PlayShell";
import LiveResultBody, { resultSummary } from "../../components/play/LiveResultBody";
import PortraitResult from "../../components/play/PortraitResult";
import { C, fonts } from "../../lib/theme";
import { useApp } from "../../lib/appState";
import { getHistory, removeHistory } from "../../lib/play/history";
import { LOCALE_TAGS } from "../../lib/i18n";

/* Finished games, kept on this phone (lib/play/history): Live games with both
   players' answers, and portraits drawn on one phone. Tap one to see its
   result again. Game links sent to the partner keep their own list
   (app/play/match), linked at the bottom. */

const NAME = {
  swipe: "gLiveSwipeName", whomore: "gLiveWhoName", sync: "gSyncName", love: "gLoveName",
  draw: "gDrawName", portrait: "gLivePortraitName", relay: "gLiveRelayName",
};
const ICON = { swipe: Zap, whomore: Timer, sync: MessageCircle, love: Heart, draw: Pencil, portrait: Smile, relay: PenLine };
const TINT = { swipe: C.pink, whomore: "#E7EFE2", sync: "#E4ECF6", love: C.pink, draw: "#F6EBD5", portrait: C.pink, relay: "#E4ECF6" };

export default function GameHistory() {
  const router = useRouter();
  const { t, lang } = useApp();
  const [list, setList] = useState(null);
  const [open, setOpen] = useState(null);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      getHistory().then((l) => alive && setList(l));
      return () => {
        alive = false;
      };
    }, [])
  );

  const fmt = (at) => {
    try {
      return new Date(at).toLocaleDateString(LOCALE_TAGS[lang] || "en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    } catch {
      return "";
    }
  };
  const nameOf = (r) => (r.type === "portrait" ? t.gPortraitName : t[NAME[r.kind]] || "");

  if (open) {
    const remove = async () => {
      await removeHistory(open.id);
      setList((l) => (l || []).filter((x) => x.id !== open.id));
      setOpen(null);
    };
    return (
      <PlayShell
        title={nameOf(open)}
        sub={fmt(open.at)}
        onBack={() => setOpen(null)}
        footer={<PlayButton label={t.histDelete} onPress={remove} tone="ghost" icon={<Trash2 size={18} color={C.pinkText} />} />}
      >
        {open.type === "portrait" ? (
          <PortraitResult drawings={open.drawings || []} autoWidget={false} />
        ) : (
          <LiveResultBody st={open.st} names={open.names || { me: open.st?.myName || t.lblYou, them: open.st?.partnerName || t.lblPartner }} fresh={false} />
        )}
      </PlayShell>
    );
  }

  return (
    <PlayShell title={t.histTitle} sub={t.histSub}>
      {list === null && <ActivityIndicator color={C.pinkText} />}
      {list !== null && !list.length && (
        <View style={[playStyles.card, { alignItems: "center", paddingVertical: 26 }]}>
          <Text style={playStyles.soft}>{t.histEmpty}</Text>
        </View>
      )}
      {(list || []).map((r) => {
        const Icon = ICON[r.kind] || Smile;
        let line = "";
        if (r.type === "live" && r.st) {
          try {
            line = resultSummary(r.st, t);
          } catch {
            line = "";
          }
        }
        const who = r.type === "live" && r.names?.them ? ` · ${r.names.them}` : "";
        return (
          <Pressable key={r.id} onPress={() => setOpen(r)} style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]} accessibilityRole="button">
            <View style={[styles.icon, { backgroundColor: TINT[r.kind] || C.pink }]}>
              <Icon size={20} color={C.pinkText} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name} numberOfLines={1}>{nameOf(r)}</Text>
              <Text style={styles.date} numberOfLines={1}>{fmt(r.at)}{who}</Text>
              {!!line && <Text style={styles.line} numberOfLines={2}>{line}</Text>}
            </View>
            <ChevronRight size={20} color={C.inkSoft} />
          </Pressable>
        );
      })}
      <Pressable onPress={() => router.push("/play/match")} style={({ pressed }) => [styles.row, styles.rowSmall, pressed && { opacity: 0.85 }]} accessibilityRole="button">
        <View style={[styles.icon, styles.iconSmall, { backgroundColor: "#E7EFE2" }]}>
          <Inbox size={18} color={C.pinkText} />
        </View>
        <Text style={[styles.name, { flex: 1 }]}>{t.histSent}</Text>
        <ChevronRight size={20} color={C.inkSoft} />
      </Pressable>
    </PlayShell>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.cardBorder, paddingVertical: 12, paddingHorizontal: 14 },
  rowSmall: { paddingVertical: 10, marginTop: 6 },
  icon: { width: 42, height: 42, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  iconSmall: { width: 36, height: 36, borderRadius: 11 },
  name: { fontFamily: fonts.bodyExtraBold, fontSize: 16, color: C.ink },
  date: { fontFamily: fonts.bodyBold, fontSize: 13, color: C.inkSoft, marginTop: 1 },
  line: { fontFamily: fonts.bodyRegular, fontSize: 14, lineHeight: 19, color: C.ink, marginTop: 3 },
});
