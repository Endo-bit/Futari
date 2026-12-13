import { useCallback, useEffect, useState } from "react";
import { View, Text, Pressable, TextInput, ActivityIndicator, StyleSheet } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Gamepad2, RefreshCw } from "lucide-react-native";
import PlayShell, { PlayButton, playStyles } from "../../components/play/PlayShell";
import FloatingHearts from "../../components/FloatingHearts";
import { C, fonts } from "../../lib/theme";
import { useApp } from "../../lib/appState";
import { bank, splitPair } from "../../lib/play/banks";
import { cardText } from "../../lib/play/rules";
import { playContent } from "../../lib/play/content";
import { verdictIndex } from "../../lib/play/logic";
import { getPlayToAnswer, answerPlayLink } from "../../lib/play/api";
import { GAME_TITLE_KEY } from "../../lib/play/inbox";
import { LOCALE_TAGS } from "../../lib/i18n";
import { track } from "../../lib/analytics";
import { EV } from "../../lib/events";

/* A game the partner sent inside Futari, played right here in the app — in
   this phone's language, with the usual back arrow — instead of on the web
   page a link opens. The cards come as ids, so each phone shows them in its
   own language; a memory quiz is the partner's own words. */

const CODE_RE = /^[A-Z0-9]{8}$/;

function Choice({ label, onPress }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.choice, pressed && { opacity: 0.85 }]} accessibilityRole="button">
      <Text style={styles.choiceLabel}>{label}</Text>
    </Pressable>
  );
}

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

export default function AnswerGame() {
  const params = useLocalSearchParams();
  const code = String(params.code || "").toUpperCase();
  const router = useRouter();
  const { t, lang, myName, partnerName } = useApp();
  const names = { me: myName || t.lblYou, them: partnerName || t.lblPartner };
  const b = bank(lang);
  const content = playContent(lang);
  const [game, setGame] = useState(undefined); // undefined loading, null not found
  const [picks, setPicks] = useState([]);
  const [draft, setDraft] = useState("");
  const [state, setState] = useState("play"); // play | sending | retry | done | already
  const [hearts, setHearts] = useState(false);

  const load = useCallback(async () => {
    if (!CODE_RE.test(code)) {
      setGame(null);
      return;
    }
    try {
      const g = await getPlayToAnswer(code);
      setGame(g);
      if (g.answered) setState("done");
    } catch (e) {
      setGame(e?.message === "NOT_FOUND" ? null : false);
    }
  }, [code]);

  useEffect(() => {
    load();
  }, [load]);

  const more = <PlayButton label={t.ansMore} onPress={() => router.replace("/play")} tone="ghost" icon={<Gamepad2 size={18} color={C.pinkText} />} />;

  if (game === undefined) {
    return (
      <PlayShell>
        <ActivityIndicator color={C.pinkText} />
      </PlayShell>
    );
  }
  if (game === false) {
    return (
      <PlayShell footer={more}>
        <Text style={playStyles.soft}>{t.plErrNet}</Text>
        <PlayButton label="↻" onPress={() => { setGame(undefined); load(); }} icon={<RefreshCw size={18} color="#fff" />} />
      </PlayShell>
    );
  }
  if (!game) {
    return (
      <PlayShell footer={more}>
        <Text style={playStyles.soft}>{t.liveErrNotFound}</Text>
      </PlayShell>
    );
  }

  const kind = game.kind;
  const title = t[GAME_TITLE_KEY[kind]] || "";
  const cards = game.cards || [];
  const total = kind === "memory" ? (game.quiz || []).length : kind === "lovetype" ? content.typeQuiz.length : cards.length;
  const i = picks.length;

  const submit = async (all) => {
    setState("sending");
    try {
      const res = await answerPlayLink(code, kind === "memory" ? { picks: all } : { answers: all });
      setGame((g) => ({ ...g, ...res, answered: true }));
      setState("done");
      setHearts(true);
      setTimeout(() => setHearts(false), 2400);
      track(EV.GAME_FINISHED, { game: kind, from: "inbox" });
    } catch (e) {
      if (e?.message === "ALREADY_ANSWERED") {
        setState("already");
        return;
      }
      setState("retry");
    }
  };

  const pick = (v) => {
    if (state !== "play" || i >= total) return;
    const next = [...picks, v];
    setPicks(next);
    setDraft("");
    if (next.length === total) submit(next);
  };

  if (state === "already") {
    return (
      <PlayShell title={title} footer={more}>
        <Text style={playStyles.soft}>{t.ansAlready}</Text>
      </PlayShell>
    );
  }

  /* ── Result: the same "open together" view the sender sees, from this side. */
  if (state === "done") {
    const fmt = (ms) => {
      try {
        return new Date(ms).toLocaleDateString(LOCALE_TAGS[lang] || "en-US", { year: "numeric", month: "long", day: "numeric" });
      } catch {
        return "";
      }
    };
    let body = null;
    if (kind === "thisorthat") {
      const verdicts = t.plMatchVerdicts;
      body = (
        <>
          <Text style={styles.score}>{t.plMatchScore.replace("{p}", String(game.percent))}</Text>
          <Text style={styles.verdict}>{verdicts[verdictIndex(game.percent, verdicts.length)]}</Text>
          {cards.map((id, k) => {
            const pair = splitPair(cardText(b, "thisOrThat", id));
            return <Pair key={k} mine={pair[game.partnerAnswers?.[k]] ?? "—"} theirs={pair[game.answers?.[k]] ?? "—"} same={game.answers?.[k] === game.partnerAnswers?.[k]} names={names} />;
          })}
        </>
      );
    } else if (kind === "whomore") {
      // My 0 = me; the sender's 0 = the sender.
      const mineWho = (v) => (v === 0 ? names.me : v === 1 ? names.them : "—");
      const theirWho = (v) => (v === 0 ? names.them : v === 1 ? names.me : "—");
      body = (
        <>
          <Text style={styles.score}>{t.plMatchScore.replace("{p}", String(game.percent))}</Text>
          {cards.map((id, k) => (
            <Pair key={k} q={cardText(b, "whoMore", id)} mine={mineWho(game.partnerAnswers?.[k])} theirs={theirWho(game.answers?.[k])} same={mineWho(game.partnerAnswers?.[k]) === theirWho(game.answers?.[k])} names={names} />
          ))}
        </>
      );
    } else if (kind === "lovetype") {
      const types = content.types;
      body = (
        <>
          <Text style={styles.score}>{t.plMatchScore.replace("{p}", String(game.percent))}</Text>
          <Text style={playStyles.kicker}>{t.ltBoth}</Text>
          <Pair mine={types[game.partnerType]?.name} theirs={types[game.type]?.name} same={game.type === game.partnerType} names={names} />
          <Text style={playStyles.soft}>{types[game.partnerType]?.line}</Text>
          <Text style={playStyles.soft}>{types[game.partnerType]?.tip}</Text>
        </>
      );
    } else if (kind === "future") {
      body = game.open ? (
        cards.map((id, k) => <Pair key={k} q={cardText(b, "future", id)} mine={game.partnerAnswers?.[k]} theirs={game.answers?.[k]} names={names} />)
      ) : (
        <View style={[playStyles.card, { alignItems: "center", paddingVertical: 26 }]}>
          <Text style={styles.verdict}>{t.ansSealed.replace("{p}", names.them).replace("{d}", fmt(game.openAt))}</Text>
        </View>
      );
    } else if (kind === "memory") {
      body = (
        <>
          <Text style={styles.score}>{t.plMemScore.replace("{s}", String(game.score ?? 0)).replace("{t}", String(game.total ?? total))}</Text>
          {game.pending > 0 && <Text style={playStyles.soft}>{t.ansPending.replace("{n}", String(game.pending)).replace("{p}", names.them)}</Text>}
          {(game.quiz || []).map((q, k) => (
            <View key={k} style={[styles.row, q.mark === true && styles.rowSame]}>
              <Text style={styles.rowQ}>{q.q}</Text>
              <Text style={styles.rowLine}>
                <Text style={styles.rowWho}>{names.me}: </Text>
                {q.partner}
              </Text>
              {q.right != null && (
                <Text style={styles.rowLine}>
                  <Text style={styles.rowWho}>{t.plMemRight}: </Text>
                  {q.right}
                </Text>
              )}
            </View>
          ))}
        </>
      );
    }
    return (
      <PlayShell title={title} footer={more}>
        <Text style={playStyles.kicker}>{t.openTogether}</Text>
        {body}
        <FloatingHearts active={hearts} />
      </PlayShell>
    );
  }

  /* ── Playing ─────────────────────────────────────────────── */
  let play = null;
  if (i < total) {
    if (kind === "thisorthat") {
      const pair = splitPair(cardText(b, "thisOrThat", cards[i]));
      play = (
        <>
          <Choice label={pair[0]} onPress={() => pick(0)} />
          <Text style={styles.heart}>♡</Text>
          <Choice label={pair[1]} onPress={() => pick(1)} />
        </>
      );
    } else if (kind === "whomore") {
      play = (
        <>
          <Text style={styles.q}>{cardText(b, "whoMore", cards[i])}</Text>
          <Choice label={names.me} onPress={() => pick(0)} />
          <Choice label={names.them} onPress={() => pick(1)} />
        </>
      );
    } else if (kind === "lovetype") {
      const item = content.typeQuiz[i];
      play = (
        <>
          <Text style={styles.q}>{item.q}</Text>
          {item.a.map((a, k) => (
            <Choice key={k} label={a} onPress={() => pick(k)} />
          ))}
        </>
      );
    } else if (kind === "memory" && game.quiz[i].mode === "choice") {
      play = (
        <>
          <Text style={styles.q}>{game.quiz[i].q}</Text>
          {game.quiz[i].options.map((o, k) => (
            <Choice key={k} label={o} onPress={() => pick(k)} />
          ))}
        </>
      );
    } else {
      const q = kind === "memory" ? game.quiz[i].q : cardText(b, "future", cards[i]);
      const max = kind === "future" ? 200 : 60;
      play = (
        <>
          <Text style={styles.q}>{q}</Text>
          <TextInput
            value={draft}
            onChangeText={(v) => setDraft(v.slice(0, max))}
            placeholder={t.ansWritePh}
            placeholderTextColor={C.inkSoft}
            multiline
            style={styles.input}
          />
          <PlayButton label={i + 1 === total ? t.ansSend : t.ansNext} onPress={() => pick(draft.trim())} disabled={!draft.trim()} />
        </>
      );
    }
  }

  const sub = kind === "memory" ? t.ansMemSub.replace("{p}", names.them) : t.ansFrom.replace("{p}", names.them);
  return (
    <PlayShell title={title} sub={sub}>
      {state === "play" && i < total && <Text style={[playStyles.kicker, { textAlign: "center" }]}>{`${i + 1} / ${total}`}</Text>}
      {state === "play" && play}
      {state === "sending" && <ActivityIndicator color={C.pinkText} />}
      {state === "retry" && (
        <>
          <Text style={playStyles.soft}>{t.plErrNet}</Text>
          <PlayButton label="↻" onPress={() => submit(picks)} icon={<RefreshCw size={18} color="#fff" />} />
        </>
      )}
    </PlayShell>
  );
}

const styles = StyleSheet.create({
  choice: { backgroundColor: C.card, borderRadius: 18, borderWidth: 1.5, borderColor: C.cardBorder, paddingVertical: 17, paddingHorizontal: 16, alignItems: "center" },
  choiceLabel: { fontFamily: fonts.bodyBold, fontSize: 17, color: C.ink, textAlign: "center" },
  heart: { fontFamily: fonts.scriptBold, fontSize: 24, lineHeight: 32, color: C.pinkText, textAlign: "center" },
  q: { fontFamily: fonts.scriptBold, fontSize: 28, lineHeight: 38, paddingHorizontal: 8, color: C.ink, textAlign: "center" },
  input: { backgroundColor: C.card, borderRadius: 14, borderWidth: 1.5, borderColor: C.cardBorder, padding: 12, minHeight: 90, fontFamily: fonts.bodyRegular, fontSize: 16, color: C.ink, textAlignVertical: "top" },
  score: { fontFamily: fonts.scriptBold, fontSize: 48, lineHeight: 60, paddingHorizontal: 20, letterSpacing: 3, color: C.pinkText, textAlign: "center" },
  verdict: { fontFamily: fonts.bodyBold, fontSize: 17, color: C.ink, textAlign: "center" },
  row: { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.cardBorder, paddingVertical: 11, paddingHorizontal: 14, gap: 3 },
  rowSame: { backgroundColor: "#FFF6F7", borderColor: C.pinkDeep },
  rowQ: { fontFamily: fonts.bodyExtraBold, fontSize: 14, color: C.pinkText, marginBottom: 2 },
  rowLine: { fontFamily: fonts.bodyRegular, fontSize: 15.5, lineHeight: 22, color: C.ink },
  rowWho: { fontFamily: fonts.bodyExtraBold, color: C.inkSoft },
});
