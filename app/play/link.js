import { useCallback, useEffect, useState } from "react";
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from "react-native";
import { useLocalSearchParams, useFocusEffect } from "expo-router";
import { RefreshCw, Send } from "lucide-react-native";
import PlayShell, { PlayButton, playStyles } from "../../components/play/PlayShell";
import FloatingHearts from "../../components/FloatingHearts";
import { C, fonts } from "../../lib/theme";
import { useApp } from "../../lib/appState";
import { bank, splitPair } from "../../lib/play/banks";
import { cardText } from "../../lib/play/rules";
import { playContent } from "../../lib/play/content";
import { verdictIndex } from "../../lib/play/logic";
import { getMatches, updateMatch } from "../../lib/play/store";
import { getPlayLink, judgePlayLink } from "../../lib/play/api";
import { reshareLink } from "../../lib/play/links";
import { LOCALE_TAGS } from "../../lib/i18n";
import { track } from "../../lib/analytics";
import { EV } from "../../lib/events";

/* One sent game link: waiting for the partner, then both answers side by side
   ("open together"). Works for every link game; for typed memory answers the
   creator marks them right or wrong here. */

const SHARE_KEY = { thisorthat: "plMatchShareMsg", whomore: "whoShareMsg", memory: "plMemShareMsg", lovetype: "ltShareMsg", future: "fuShareMsg" };
const TITLE_KEY = { thisorthat: "plMatchName", whomore: "gWhoName", memory: "plMemoryName", lovetype: "plTypeName", future: "gFutureName" };

function Pair({ q, mine, theirs, same, names }) {
  return (
    <View style={[styles.row, same && styles.rowSame]}>
      {!!q && <Text style={styles.rowQ}>{q}</Text>}
      <Text style={styles.rowLine}>
        <Text style={styles.rowWho}>{names.me}: </Text>
        {mine}
      </Text>
      <Text style={styles.rowLine}>
        <Text style={styles.rowWho}>{names.them}: </Text>
        {theirs}
      </Text>
    </View>
  );
}

export default function LinkResult() {
  const { code, sent } = useLocalSearchParams();
  const { t, lang, showToast, me, api, isDemo, partnerName, myName } = useApp();
  const paired = !!me?.pairId && !isDemo && !!api?.sendGameToPartner;
  // Names, not "you" and "your partner", on every answer.
  const names = { me: myName || t.lblYou, them: !!me?.pairId && !isDemo ? partnerName : t.lblPartner };
  const b = bank(lang);
  const [entry, setEntry] = useState(undefined);
  const [res, setRes] = useState(null);
  const [hearts, setHearts] = useState(false);
  const [marks, setMarks] = useState({});
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const list = await getMatches();
    const e = list.find((m) => m.code === code) || null;
    setEntry(e);
    if (!e) return;
    try {
      const r = await getPlayLink(e.code);
      setRes(r);
      if (r.answered && !e.answered) {
        await updateMatch(e.code, { answered: true });
        setHearts(true);
        setTimeout(() => setHearts(false), 2400);
        track(EV.GAME_RESULT_SEEN, { game: e.kind });
      }
    } catch {
      // Offline: keep what we had.
    }
  }, [code]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  // While waiting, look again every 15 seconds.
  useEffect(() => {
    if (!res || res.answered) return undefined;
    const timer = setInterval(refresh, 15000);
    return () => clearInterval(timer);
  }, [res, refresh]);

  if (entry === undefined) {
    return (
      <PlayShell>
        <ActivityIndicator color={C.pinkText} />
      </PlayShell>
    );
  }
  if (!entry) {
    return (
      <PlayShell>
        <Text style={playStyles.soft}>{t.liveErrNotFound}</Text>
      </PlayShell>
    );
  }

  const kind = entry.kind;
  const title = t[TITLE_KEY[kind]] || "";
  const waiting = !res?.answered;
  const fmt = (ms) => {
    try {
      return new Date(ms).toLocaleDateString(LOCALE_TAGS[lang] || "en-US", { year: "numeric", month: "long", day: "numeric" });
    } catch {
      return "";
    }
  };

  const inApp = sent === "partner" || !!entry.sentInApp;
  const sendInApp = async () => {
    setBusy(true);
    try {
      await api.sendGameToPartner(entry.code, entry.ownerToken);
      await updateMatch(entry.code, { sentInApp: true });
      setEntry({ ...entry, sentInApp: true });
    } catch {
      showToast(t.plErrNet, "info");
    } finally {
      setBusy(false);
    }
  };

  const footer = waiting ? (
    <>
      <PlayButton label={t.plMatchRefresh} onPress={refresh} icon={<RefreshCw size={18} color="#fff" />} />
      {paired && !inApp && (
        <PlayButton label={t.sgToPartner.replace("{n}", partnerName)} onPress={sendInApp} disabled={busy} tone="ghost" icon={<Send size={18} color={busy ? C.inkSoft : C.pinkText} />} />
      )}
      <PlayButton label={paired ? t.sgAsLink : t.plMatchSend} onPress={() => reshareLink(entry.code, t[SHARE_KEY[kind]] || "{url}")} tone="ghost" icon={<Send size={18} color={C.pinkText} />} />
    </>
  ) : null;

  let body = null;
  if (waiting) {
    body = (
      <View style={[playStyles.card, { alignItems: "center", gap: 10, paddingVertical: 26 }]}>
        <ActivityIndicator color={C.pinkText} />
        <Text style={playStyles.soft}>{inApp ? t.sgWaiting.replace("{n}", partnerName) : t.plMatchWaiting}</Text>
      </View>
    );
  } else if (kind === "thisorthat") {
    const verdicts = t.plMatchVerdicts;
    body = (
      <>
        <Text style={styles.score}>{t.plMatchScore.replace("{p}", String(res.percent))}</Text>
        <Text style={styles.verdict}>{verdicts[verdictIndex(res.percent, verdicts.length)]}</Text>
        {(res.cards || []).map((id, k) => {
          const pair = splitPair(cardText(b, "thisOrThat", id));
          return <Pair key={k} mine={pair[res.answers?.[k]] ?? "—"} theirs={pair[res.partnerAnswers?.[k]] ?? "—"} same={res.answers?.[k] === res.partnerAnswers?.[k]} names={names} />;
        })}
      </>
    );
  } else if (kind === "whomore") {
    // My 0 = me; their 0 = themselves. Show who each of us pointed at.
    const mineWho = (v) => (v === 0 ? names.me : v === 1 ? names.them : "—");
    const theirWho = (v) => (v === 0 ? names.them : v === 1 ? names.me : "—");
    body = (
      <>
        <Text style={styles.score}>{t.plMatchScore.replace("{p}", String(res.percent))}</Text>
        {(res.cards || []).map((id, k) => (
          <Pair key={k} q={cardText(b, "whoMore", id)} mine={mineWho(res.answers?.[k])} theirs={theirWho(res.partnerAnswers?.[k])} same={mineWho(res.answers?.[k]) === theirWho(res.partnerAnswers?.[k])} names={names} />
        ))}
      </>
    );
  } else if (kind === "lovetype") {
    const types = playContent(lang).types;
    body = (
      <>
        <Text style={styles.score}>{t.plMatchScore.replace("{p}", String(res.percent))}</Text>
        <Text style={playStyles.kicker}>{t.ltBoth}</Text>
        <Pair mine={types[res.type]?.name} theirs={types[res.partnerType]?.name} same={res.type === res.partnerType} names={names} />
        <Text style={playStyles.soft}>{types[res.partnerType]?.line}</Text>
        <Text style={playStyles.soft}>{types[res.partnerType]?.tip}</Text>
      </>
    );
  } else if (kind === "future") {
    body = res.open ? (
      (res.cards || []).map((id, k) => <Pair key={k} q={cardText(b, "future", id)} mine={res.answers?.[k]} theirs={res.partnerAnswers?.[k]} names={names} />)
    ) : (
      <View style={[playStyles.card, { alignItems: "center", paddingVertical: 26 }]}>
        <Text style={styles.verdict}>{t.fuSealedUntil.replace("{d}", fmt(res.openAt))}</Text>
      </View>
    );
  } else if (kind === "memory") {
    const quiz = res.quiz || [];
    const needsJudge = quiz.some((q) => q.mode === "text" && q.mark === null);
    const sendMarks = async () => {
      setBusy(true);
      try {
        const m = quiz.map((q, k) => (q.mode === "text" ? marks[k] === true : null));
        setRes({ ...res, ...(await judgePlayLink(entry.code, entry.ownerToken, m)) });
      } catch {
        showToast(t.plErrNet, "info");
      } finally {
        setBusy(false);
      }
    };
    body = (
      <>
        <Text style={styles.score}>{t.plMemScore.replace("{s}", String(res.score)).replace("{t}", String(res.total))}</Text>
        {needsJudge && <Text style={playStyles.kicker}>{t.memJudge}</Text>}
        {quiz.map((q, k) => (
          <View key={k} style={[styles.row, q.mark === true && styles.rowSame]}>
            <Text style={styles.rowQ}>{q.q}</Text>
            <Text style={styles.rowLine}>
              <Text style={styles.rowWho}>{names.them}: </Text>
              {q.partner}
            </Text>
            <Text style={styles.rowLine}>
              <Text style={styles.rowWho}>{t.plMemRight}: </Text>
              {q.right}
            </Text>
            {q.mode === "text" && q.mark === null && (
              <View style={styles.judgeRow}>
                {[true, false].map((v) => (
                  <Pressable key={String(v)} onPress={() => setMarks((m) => ({ ...m, [k]: v }))} style={[styles.judgeBtn, marks[k] === v && styles.judgeOn]} accessibilityRole="button">
                    <Text style={[styles.judgeLabel, marks[k] === v && { color: "#fff" }]}>{v ? t.memJudgeRight : t.memJudgeWrong}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        ))}
        {needsJudge && <PlayButton label={t.memJudgeSave} onPress={sendMarks} disabled={busy || quiz.some((q, k) => q.mode === "text" && q.mark === null && marks[k] === undefined)} />}
      </>
    );
  }

  return (
    <PlayShell title={title} footer={footer}>
      {!waiting && <Text style={playStyles.kicker}>{t.openTogether}</Text>}
      {body}
      <FloatingHearts active={hearts} />
    </PlayShell>
  );
}

const styles = StyleSheet.create({
  score: { fontFamily: fonts.scriptBold, fontSize: 48, lineHeight: 60, paddingHorizontal: 20, letterSpacing: 3, color: C.pinkText, textAlign: "center" },
  verdict: { fontFamily: fonts.bodyBold, fontSize: 17, color: C.ink, textAlign: "center" },
  row: { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.cardBorder, paddingVertical: 11, paddingHorizontal: 14, gap: 3 },
  rowSame: { backgroundColor: "#FFF6F7", borderColor: C.pinkDeep },
  rowQ: { fontFamily: fonts.bodyExtraBold, fontSize: 14, color: C.pinkText, marginBottom: 2 },
  rowLine: { fontFamily: fonts.bodyRegular, fontSize: 15.5, lineHeight: 22, color: C.ink },
  rowWho: { fontFamily: fonts.bodyExtraBold, color: C.inkSoft },
  judgeRow: { flexDirection: "row", gap: 8, marginTop: 6 },
  judgeBtn: { flex: 1, paddingVertical: 10, borderRadius: 999, borderWidth: 1.5, borderColor: C.pinkDeep, alignItems: "center" },
  judgeOn: { backgroundColor: C.pinkDeep },
  judgeLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 15, color: C.pinkText },
});
