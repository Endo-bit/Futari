import { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, Pressable, Animated, PanResponder, Dimensions, ActivityIndicator, StyleSheet } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Send, Zap, RefreshCw } from "lucide-react-native";
import PlayShell, { PlayButton, playStyles } from "../../components/play/PlayShell";
import { C, fonts } from "../../lib/theme";
import { useApp } from "../../lib/appState";
import { bank, splitPair } from "../../lib/play/banks";
import { cardText, pickCards } from "../../lib/play/rules";
import { getRecentCards, rememberCards, saveSwipeAnswers } from "../../lib/play/store";
import { useAdultMode } from "../../lib/play/adult";
import { sendPlayLink } from "../../lib/play/links";
import { track } from "../../lib/analytics";
import { EV } from "../../lib/events";

/* This or that, and (with ?list=whoMore) "who's more likely…".

   Twelve cards (ten for who's-more) are drawn at random from a bank of
   dozens, skipping the ones seen recently — so every round is different —
   with 18+ cards mixed in when that mode is on. Swipe or tap a side. When the
   round is done: send the same cards to your partner as a link (answered in a
   browser), play Live on two phones, or go again. */

const SWIPE_AT = 90;

export default function SwipeGame() {
  const router = useRouter();
  const { list: listParam } = useLocalSearchParams();
  const list = listParam === "whoMore" ? "whoMore" : "thisOrThat";
  const who = list === "whoMore";
  const count = who ? 10 : 12;
  const { t, lang, showToast } = useApp();
  const b = bank(lang);
  const [adult] = useAdultMode();
  const [cards, setCards] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [busy, setBusy] = useState(false);
  const pos = useRef(new Animated.ValueXY()).current;
  const answersRef = useRef([]);
  const lockRef = useRef(false);

  const deal = useCallback(async () => {
    const recent = await getRecentCards(list);
    const ids = pickCards({ size: b[list].length, adultSize: (b[`${list}Adult`] || []).length, count, adult, recent });
    answersRef.current = [];
    setAnswers([]);
    setCards(ids);
  }, [list, adult, count]); // eslint-disable-line

  useEffect(() => {
    deal();
  }, [deal]);

  const commit = (side) => {
    if (lockRef.current || !cards || answersRef.current.length >= cards.length) return;
    lockRef.current = true;
    const width = Dimensions.get("window").width;
    Animated.timing(pos, { toValue: { x: side === 0 ? -width * 1.2 : width * 1.2, y: 0 }, duration: 200, useNativeDriver: false }).start(() => {
      const next = [...answersRef.current, side];
      answersRef.current = next;
      setAnswers(next);
      pos.setValue({ x: 0, y: 0 });
      lockRef.current = false;
      if (next.length === cards.length) {
        rememberCards(list, cards);
        if (!who) saveSwipeAnswers(next);
        track(EV.GAME_FINISHED, { game: who ? "whomore" : "swipe" });
      }
    });
  };
  const commitRef = useRef(commit);
  commitRef.current = commit;

  const responder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: Animated.event([null, { dx: pos.x }], { useNativeDriver: false }),
      onPanResponderRelease: (_e, g) => {
        if (g.dx <= -SWIPE_AT) commitRef.current(0);
        else if (g.dx >= SWIPE_AT) commitRef.current(1);
        else Animated.spring(pos, { toValue: { x: 0, y: 0 }, friction: 6, useNativeDriver: false }).start();
      },
      onPanResponderTerminate: () => Animated.spring(pos, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start(),
    })
  ).current;

  const send = async () => {
    setBusy(true);
    try {
      const code = await sendPlayLink({
        kind: who ? "whomore" : "thisorthat",
        lang,
        cards,
        answers,
        message: who ? t.whoShareMsg : t.plMatchShareMsg,
      });
      router.push({ pathname: "/play/link", params: { code } });
    } catch {
      showToast(t.plErrNet, "info");
    } finally {
      setBusy(false);
    }
  };

  const title = who ? t.gWhoName : t.plSwipeName;

  if (!cards) {
    return (
      <PlayShell title={title}>
        <ActivityIndicator color={C.pinkText} />
      </PlayShell>
    );
  }

  const done = answers.length === cards.length;
  if (done) {
    return (
      <PlayShell
        title={t.plSwipeDoneTitle}
        sub={t.plSwipeDoneBody}
        footer={
          <>
            <PlayButton label={t.modeLink} onPress={send} disabled={busy} icon={<Send size={18} color="#fff" />} />
            <PlayButton label={t.modeLive} onPress={() => router.push({ pathname: "/play/live", params: { kind: who ? "whomore" : "swipe" } })} tone="ghost" icon={<Zap size={18} color={C.pinkText} />} />
          </>
        }
      >
        <View style={{ gap: 8 }}>
          {cards.map((id, i) => {
            if (who) {
              return (
                <View key={i} style={styles.resultRow}>
                  <Text style={[styles.resultOpt, { flex: 2 }]}>{cardText(b, list, id)}</Text>
                  <Text style={[styles.resultOpt, styles.resultPicked, { textAlign: "right" }]}>{answers[i] === 0 ? t.whoMe : t.whoYou}</Text>
                </View>
              );
            }
            const pair = splitPair(cardText(b, list, id));
            return (
              <View key={i} style={styles.resultRow}>
                <Text style={[styles.resultOpt, answers[i] === 0 && styles.resultPicked]}>{pair[0]}</Text>
                <Text style={styles.resultVs}>·</Text>
                <Text style={[styles.resultOpt, { textAlign: "right" }, answers[i] === 1 && styles.resultPicked]}>{pair[1]}</Text>
              </View>
            );
          })}
        </View>
        <Pressable onPress={deal} style={styles.retry} hitSlop={8} accessibilityRole="button">
          <RefreshCw size={15} color={C.inkSoft} />
          <Text style={styles.retryLabel}>{t.plRetry}</Text>
        </Pressable>
      </PlayShell>
    );
  }

  const i = answers.length;
  const id = cards[i];
  const rotate = pos.x.interpolate({ inputRange: [-200, 0, 200], outputRange: ["-12deg", "0deg", "12deg"] });
  const leftGlow = pos.x.interpolate({ inputRange: [-120, 0], outputRange: [1, 0], extrapolate: "clamp" });
  const rightGlow = pos.x.interpolate({ inputRange: [0, 120], outputRange: [0, 1], extrapolate: "clamp" });
  const sides = who ? [t.whoMe, t.whoYou] : splitPair(cardText(b, list, id));

  return (
    <PlayShell title={title} scroll={false}>
      <Text style={playStyles.kicker}>{t.plTypeCount.replace("{i}", String(i + 1)).replace("{t}", String(cards.length))}</Text>
      {who ? <Text style={styles.whoQ}>{cardText(b, list, id)}</Text> : <Text style={playStyles.soft}>{t.plSwipeHint}</Text>}
      <View style={styles.stage}>
        <Animated.View {...responder.panHandlers} style={[styles.card, { transform: [{ translateX: pos.x }, { rotate }] }]}>
          <Pressable style={styles.half} onPress={() => commit(0)} accessibilityRole="button">
            <Animated.View style={[StyleSheet.absoluteFill, styles.glowLeft, { opacity: leftGlow }]} />
            <Text style={styles.option}>{sides[0]}</Text>
            <Text style={styles.arrow}>←</Text>
          </Pressable>
          <View style={styles.divider}>
            <Text style={styles.heart}>♡</Text>
          </View>
          <Pressable style={styles.half} onPress={() => commit(1)} accessibilityRole="button">
            <Animated.View style={[StyleSheet.absoluteFill, styles.glowRight, { opacity: rightGlow }]} />
            <Text style={styles.option}>{sides[1]}</Text>
            <Text style={styles.arrow}>→</Text>
          </Pressable>
        </Animated.View>
      </View>
    </PlayShell>
  );
}

const styles = StyleSheet.create({
  stage: { flex: 1, justifyContent: "center", paddingBottom: 40 },
  whoQ: { fontFamily: fonts.scriptSemiBold, fontSize: 30, lineHeight: 40, paddingRight: 8, color: C.ink },
  card: { flexDirection: "row", minHeight: 260, backgroundColor: C.card, borderRadius: 26, borderWidth: 1, borderColor: C.cardBorder, overflow: "hidden", shadowColor: "#785046", shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  half: { flex: 1, alignItems: "center", justifyContent: "center", padding: 16, gap: 14 },
  glowLeft: { backgroundColor: C.pink },
  glowRight: { backgroundColor: "#E7EFE2" },
  option: { fontFamily: fonts.scriptBold, fontSize: 30, lineHeight: 40, paddingHorizontal: 4, color: C.ink, textAlign: "center" },
  arrow: { fontFamily: fonts.bodyBold, fontSize: 18, color: C.inkSoft },
  divider: { width: 1, backgroundColor: C.cardBorder, alignItems: "center", justifyContent: "center" },
  heart: { position: "absolute", width: 30, textAlign: "center", backgroundColor: C.card, fontSize: 18, color: C.pinkText },
  resultRow: { flexDirection: "row", alignItems: "center", backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.cardBorder, paddingVertical: 11, paddingHorizontal: 14, gap: 8 },
  resultOpt: { flex: 1, fontFamily: fonts.bodyRegular, fontSize: 15, color: C.inkSoft },
  resultPicked: { fontFamily: fonts.bodyExtraBold, color: C.pinkText },
  resultVs: { fontFamily: fonts.bodyBold, fontSize: 15, color: C.inkSoft },
  retry: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "center", paddingVertical: 8 },
  retryLabel: { fontFamily: fonts.bodyBold, fontSize: 15, color: C.inkSoft },
});
