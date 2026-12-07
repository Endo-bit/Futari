import { View, Text, Pressable, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../../lib/auth";
import {
  Sparkles, ArrowLeftRight, Users, Brain, Mail, Grid3x3, ChevronRight, Telescope, Inbox, Zap, Timer, Heart, Pencil,
  MessageCircle, Dices, BookOpen, Smile, LogIn, Gift, PenLine, History,
} from "lucide-react-native";
import PlayShell, { PlayButton } from "../../components/play/PlayShell";
import AdultToggle from "../../components/play/AdultToggle";
import { C, fonts } from "../../lib/theme";
import { useApp } from "../../lib/appState";
import { useGameInbox } from "../../lib/play/inbox";
import { useLiveInvite } from "../../lib/play/useLiveInvite";
import { track } from "../../lib/analytics";
import { EV } from "../../lib/events";

/* The games, all playable before an account exists. Reached from the first
   screen of onboarding and, once signed in, from Home. Grouped by how they're
   played: sent as a link, Live on two phones, together on one phone, alone. */

const PINK = C.pink;
const SAGE = "#E7EFE2";
const SKY = "#E4ECF6";
const SAND = "#F6EBD5";

const LIVE_NAME = {
  swipe: "gLiveSwipeName", whomore: "gLiveWhoName", sync: "gSyncName", love: "gLoveName",
  draw: "gDrawName", portrait: "gLivePortraitName", relay: "gLiveRelayName",
};

const SECTIONS = [
  {
    title: "secLink",
    games: [
      { id: "swipe", path: "/play/swipe", Icon: ArrowLeftRight, tint: SAGE, name: "plSwipeName", desc: "plSwipeDesc" },
      { id: "who", path: "/play/swipe", params: { list: "whoMore" }, Icon: Users, tint: PINK, name: "gWhoName", desc: "gWhoDesc" },
      { id: "memory", path: "/play/memory", Icon: Brain, tint: SKY, name: "plMemoryName", desc: "plMemoryDesc" },
      { id: "type", path: "/play/type", Icon: Sparkles, tint: PINK, name: "plTypeName", desc: "plTypeDesc" },
      { id: "future", path: "/play/future", Icon: Telescope, tint: SAND, name: "gFutureName", desc: "gFutureDesc" },
      { id: "sent", path: "/play/match", Icon: Inbox, tint: SAGE, name: "sentTitle" },
    ],
  },
  {
    title: "secLive",
    games: [
      { id: "live_swipe", path: "/play/live", params: { kind: "swipe" }, Icon: Zap, tint: PINK, name: "gLiveSwipeName", desc: "gLiveSwipeDesc" },
      { id: "live_whomore", path: "/play/live", params: { kind: "whomore" }, Icon: Timer, tint: SAGE, name: "gLiveWhoName", desc: "gLiveWhoDesc" },
      { id: "live_sync", path: "/play/live", params: { kind: "sync" }, Icon: MessageCircle, tint: SKY, name: "gSyncName", desc: "gSyncDesc" },
      { id: "live_love", path: "/play/live", params: { kind: "love" }, Icon: Heart, tint: PINK, name: "gLoveName", desc: "gLoveDesc" },
      { id: "live_draw", path: "/play/live", params: { kind: "draw" }, Icon: Pencil, tint: SAND, name: "gDrawName", desc: "gDrawDesc" },
      { id: "live_portrait", path: "/play/live", params: { kind: "portrait" }, Icon: Smile, tint: PINK, name: "gLivePortraitName", desc: "gLivePortraitDesc" },
      { id: "live_relay", path: "/play/live", params: { kind: "relay" }, Icon: PenLine, tint: SKY, name: "gLiveRelayName", desc: "gLiveRelayDesc" },
      { id: "live_join", path: "/play/live", Icon: LogIn, tint: SAGE, name: "liveJoin" },
    ],
  },
  {
    title: "secOne",
    games: [
      { id: "deep", path: "/play/deep", Icon: MessageCircle, tint: PINK, name: "gDeepName", desc: "gDeepDesc" },
      { id: "truthdare", path: "/play/truthdare", Icon: Dices, tint: SAGE, name: "gTdName", desc: "gTdDesc" },
      { id: "relay", path: "/play/relay", Icon: BookOpen, tint: SKY, name: "gRelayName", desc: "gRelayDesc" },
      { id: "portrait", path: "/play/portrait", Icon: Smile, tint: SAND, name: "gPortraitName", desc: "gPortraitDesc" },
    ],
  },
  {
    title: "secSolo",
    games: [
      { id: "capsule", path: "/play/capsule", Icon: Mail, tint: SAND, name: "plCapsuleName", desc: "plCapsuleDesc" },
      { id: "bingo", path: "/play/bingo", Icon: Grid3x3, tint: SAGE, name: "plBingoName", desc: "plBingoDesc" },
    ],
  },
];

export default function PlayHub() {
  const router = useRouter();
  const { t, partnerName } = useApp();
  const { isSignedIn } = useAuth();
  const inbox = useGameInbox();
  const unplayed = (inbox.list || []).filter((g) => !g.answered).length;
  const { invite } = useLiveInvite(true);

  const open = (g) => {
    track(EV.GAME_OPENED, { game: g.id, signed_in: !!isSignedIn });
    router.push(g.params ? { pathname: g.path, params: g.params } : g.path);
  };

  return (
    <PlayShell
      title={t.plHubTitle}
      sub={t.plHubSub}
      onBack={() => (router.canGoBack() ? router.back() : router.replace(isSignedIn ? "/(tabs)/home" : "/"))}
      footer={!isSignedIn ? <PlayButton label={t.plStartDiary} onPress={() => router.replace("/")} /> : null}
    >
      {!!invite && (
        <Pressable
          onPress={() => {
            track(EV.GAME_OPENED, { game: "live_join", via: "hub_invite" });
            router.push({ pathname: "/play/live", params: { code: invite.code } });
          }}
          style={({ pressed }) => [styles.row, styles.rowNew, styles.rowLive, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
        >
          <View style={[styles.icon, { backgroundColor: "#fff" }]}>
            <Zap size={22} color={C.pinkText} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{t.liveInvited.replace("{p}", invite.fromName || partnerName).replace("{g}", t[LIVE_NAME[invite.kind]] || "")}</Text>
            <Text style={styles.desc}>{t.liveInviteJoin}</Text>
          </View>
          <ChevronRight size={20} color={C.pinkText} />
        </Pressable>
      )}
      <AdultToggle />
      {inbox.can && (
        <Pressable onPress={() => router.push("/play/inbox")} style={({ pressed }) => [styles.row, unplayed > 0 && styles.rowNew, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <View style={[styles.icon, { backgroundColor: PINK }]}>
            <Gift size={22} color={C.pinkText} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{t.sgInboxTitle.replace("{n}", partnerName)}</Text>
            <Text style={styles.desc}>{unplayed > 0 ? t.sgInboxNew.replace("{c}", String(unplayed)) : t.sgInboxDesc}</Text>
          </View>
          <ChevronRight size={20} color={C.inkSoft} />
        </Pressable>
      )}
      <Pressable onPress={() => router.push("/play/history")} style={({ pressed }) => [styles.row, styles.rowSmall, pressed && { opacity: 0.85 }]} accessibilityRole="button">
        <View style={[styles.icon, styles.iconSmall, { backgroundColor: SAND }]}>
          <History size={18} color={C.pinkText} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{t.histOpen}</Text>
        </View>
        <ChevronRight size={20} color={C.inkSoft} />
      </Pressable>
      {SECTIONS.map((sec) => (
        <View key={sec.title} style={{ gap: 10 }}>
          <Text style={styles.section}>{t[sec.title]}</Text>
          {sec.games.map((g) => (
            <Pressable key={g.id} onPress={() => open(g)} style={({ pressed }) => [styles.row, !g.desc && styles.rowSmall, pressed && { opacity: 0.85 }]} accessibilityRole="button">
              <View style={[styles.icon, !g.desc && styles.iconSmall, { backgroundColor: g.tint }]}>
                <g.Icon size={g.desc ? 22 : 18} color={C.pinkText} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{t[g.name]}</Text>
                {!!g.desc && <Text style={styles.desc}>{t[g.desc]}</Text>}
              </View>
              <ChevronRight size={20} color={C.inkSoft} />
            </Pressable>
          ))}
        </View>
      ))}
    </PlayShell>
  );
}

const styles = StyleSheet.create({
  section: { fontFamily: fonts.bodyExtraBold, fontSize: 13, letterSpacing: 1.1, color: C.pinkText, marginTop: 8 },
  rowSmall: { paddingVertical: 10 },
  rowNew: { borderColor: C.pinkDeep, borderWidth: 1.5 },
  rowLive: { backgroundColor: "#FFF6F7" },
  iconSmall: { width: 36, height: 36, borderRadius: 11 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.cardBorder, paddingVertical: 14, paddingHorizontal: 14 },
  icon: { width: 46, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  name: { fontFamily: fonts.bodyExtraBold, fontSize: 16.5, color: C.ink },
  desc: { fontFamily: fonts.bodyRegular, fontSize: 14.5, lineHeight: 20, color: C.inkSoft, marginTop: 2 },
});
