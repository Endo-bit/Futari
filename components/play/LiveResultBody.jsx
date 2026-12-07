import { useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { Copy } from "lucide-react-native";
import * as Clipboard from "expo-clipboard";
import { DrawingView } from "./DrawPad";
import PortraitResult from "./PortraitResult";
import { playStyles } from "./PlayShell";
import { C, fonts } from "../../lib/theme";
import { useApp } from "../../lib/appState";
import { bank, splitPair } from "../../lib/play/banks";
import { cardText, agreePercent, syncMatches, sharedWords, normWord } from "../../lib/play/rules";

/* What a finished Live game shows: both answers side by side, labelled with
   the two players' names. Used right after the game (app/play/live.js) and
   again from the game history (app/play/history.js), so `st` here is either
   the room as the server last sent it or the copy saved on this phone.

   `names` is { me, them }; `fresh` is false when reopened from the history
   (so a portrait doesn't replace the widget's picture on its own). */

const asList = (obj, n) => Array.from({ length: n }, (_, i) => (obj && obj[i] !== undefined ? obj[i] : null));

/** The two names to show for a finished room. */
export function resultNames(st, { t, myName, partnerName, paired }) {
  const me = st?.myName || myName || t.lblYou;
  const them = st?.partnerName || (paired ? partnerName : null) || t.lblPartner;
  return { me, them };
}

/** A short line for the history list: the score, or what came out of it. */
export function resultSummary(st, t) {
  const n = (st.items || []).length;
  const mine = asList(st.mine, n);
  const theirs = asList(st.theirs, n);
  if (st.kind === "swipe") return t.plMatchScore.replace("{p}", String(agreePercent(mine, theirs)));
  if (st.kind === "whomore") {
    const a = mine.map((v) => (v === 0 ? "me" : v === 1 ? "them" : null));
    const b = theirs.map((v) => (v === 0 ? "them" : v === 1 ? "me" : null));
    return t.plMatchScore.replace("{p}", String(agreePercent(a, b)));
  }
  if (st.kind === "sync") return t.liveSyncScore.replace("{s}", String(syncMatches(mine, theirs))).replace("{t}", String(n));
  if (st.kind === "love") {
    const a = Array.isArray(mine[0]) ? mine[0] : [];
    const c = Array.isArray(theirs[0]) ? theirs[0] : [];
    return `${t.liveLoveCount.replace("{n}", String(a.length))} · ${t.liveLoveCount.replace("{n}", String(c.length))}`;
  }
  if (st.kind === "draw") {
    const b = bank(st.lang || "en");
    const right = (st.rounds || []).filter((x, i) => !!x.guess && normWord(x.guess) === normWord(cardText(b, "syncWord", st.items[i]))).length;
    return t.liveSyncScore.replace("{s}", String(right)).replace("{t}", String((st.rounds || []).length));
  }
  if (st.kind === "relay") {
    const story = (st.story || []).filter(Boolean).join(" ");
    return story.length > 60 ? `${story.slice(0, 60)}…` : story;
  }
  return "";
}

function Row({ q, mine, theirs, same, names }) {
  return (
    <View style={[styles.row, same && styles.rowSame]}>
      {!!q && <Text style={styles.rowQ}>{q}</Text>}
      <Text style={styles.rowLine}>
        <Text style={styles.rowWho}>{names.me}: </Text>
        {mine ?? "—"}
      </Text>
      <Text style={styles.rowLine}>
        <Text style={styles.rowWho}>{names.them}: </Text>
        {theirs ?? "—"}
      </Text>
    </View>
  );
}

export default function LiveResultBody({ st, names, fresh = true }) {
  const { t, lang } = useApp();
  const b = bank(st.lang || lang);
  const [copied, setCopied] = useState(false);
  const n = (st.items || []).length;
  const mine = asList(st.mine, n);
  const theirs = asList(st.theirs, n);

  if (st.kind === "swipe") {
    const pct = agreePercent(mine, theirs);
    return (
      <>
        <Text style={styles.score}>{t.plMatchScore.replace("{p}", String(pct))}</Text>
        {st.items.map((id, i) => {
          const pair = splitPair(cardText(b, "thisOrThat", id));
          return <Row key={i} mine={pair[mine[i]]} theirs={pair[theirs[i]]} same={mine[i] !== null && mine[i] === theirs[i]} names={names} />;
        })}
      </>
    );
  }

  if (st.kind === "whomore") {
    // My "me" (0) points at me; their "me" points at them.
    const mineWho = mine.map((v) => (v === 0 ? "me" : v === 1 ? "them" : null));
    const theirWho = theirs.map((v) => (v === 0 ? "them" : v === 1 ? "me" : null));
    const label = (w) => (w === "me" ? names.me : w === "them" ? names.them : null);
    const pct = agreePercent(mineWho, theirWho);
    return (
      <>
        <Text style={styles.score}>{t.plMatchScore.replace("{p}", String(pct))}</Text>
        {st.items.map((id, i) => (
          <Row key={i} q={cardText(b, "whoMore", id)} mine={label(mineWho[i])} theirs={label(theirWho[i])} same={!!mineWho[i] && mineWho[i] === theirWho[i]} names={names} />
        ))}
      </>
    );
  }

  if (st.kind === "sync") {
    const m = syncMatches(mine, theirs);
    return (
      <>
        <Text style={styles.score}>{t.liveSyncScore.replace("{s}", String(m)).replace("{t}", String(n))}</Text>
        {st.items.map((id, i) => (
          <Row key={i} q={cardText(b, "syncWord", id)} mine={mine[i]} theirs={theirs[i]} same={!!normWord(mine[i]) && normWord(mine[i]) === normWord(theirs[i])} names={names} />
        ))}
      </>
    );
  }

  if (st.kind === "love") {
    const a = Array.isArray(mine[0]) ? mine[0] : [];
    const c = Array.isArray(theirs[0]) ? theirs[0] : [];
    const shared = sharedWords(a, c);
    return (
      <>
        {shared.length > 0 && <Text style={styles.verdict}>{t.liveShared.replace("{n}", shared.join("、"))}</Text>}
        <View style={[playStyles.card, { gap: 6 }]}>
          <Text style={styles.rowWho}>
            {names.them} · {t.liveLoveCount.replace("{n}", String(c.length))}
          </Text>
          <View style={styles.chips}>
            {c.map((w, i) => (
              <Text key={i} style={[styles.chip, styles.chipThem]}>{w}</Text>
            ))}
          </View>
        </View>
        <View style={[playStyles.card, { gap: 6 }]}>
          <Text style={styles.rowWho}>
            {names.me} · {t.liveLoveCount.replace("{n}", String(a.length))}
          </Text>
          <View style={styles.chips}>
            {a.map((w, i) => (
              <Text key={i} style={styles.chip}>{w}</Text>
            ))}
          </View>
        </View>
      </>
    );
  }

  if (st.kind === "portrait") {
    const drawings = [
      { data: st.theirs?.[0] || null, caption: t.ptDrew.replace("{a}", names.them).replace("{b}", names.me) },
      { data: st.mine?.[0] || null, caption: t.ptDrew.replace("{a}", names.me).replace("{b}", names.them) },
    ];
    return <PortraitResult drawings={drawings} autoWidget={fresh} />;
  }

  if (st.kind === "relay") {
    const story = st.story || [];
    const writer = (i) => (i % 2 === 0 ? "host" : "guest");
    const written = story.filter(Boolean);
    const copy = async () => {
      try {
        await Clipboard.setStringAsync(written.join(" "));
        setCopied(true);
      } catch {
        // Clipboard unavailable.
      }
    };
    return (
      <>
        <View style={[playStyles.card, { minHeight: 140 }]}>
          <Text style={styles.storyText}>
            {story.map((x, i) =>
              x ? (
                <Text key={i} style={writer(i) === st.role ? null : styles.storyThem}>
                  {i ? " " : ""}
                  {x}
                </Text>
              ) : null
            )}
          </Text>
        </View>
        <Text style={styles.legend}>
          <Text>{names.me}</Text>
          <Text> · </Text>
          <Text style={styles.storyThem}>{names.them}</Text>
        </Text>
        <Pressable onPress={copy} style={styles.copyBtn} hitSlop={8} accessibilityRole="button">
          <Copy size={15} color={C.pinkText} />
          <Text style={styles.copyLabel}>{copied ? `✓ ${t.relayCopy}` : t.relayCopy}</Text>
        </Pressable>
      </>
    );
  }

  if (st.kind === "draw") {
    const rounds = st.rounds || [];
    const word = (i) => cardText(b, "syncWord", st.items[i]);
    return (
      <>
        {rounds.map((x, i) => {
          const right = !!x.guess && normWord(x.guess) === normWord(word(i));
          const drewName = x.drawer === st.role ? names.me : names.them;
          const guessName = x.drawer === st.role ? names.them : names.me;
          return (
            <View key={i} style={[styles.row, right && styles.rowSame, { alignItems: "center" }]}>
              <Text style={styles.rowQ}>{t.liveRound.replace("{s}", String(i + 1)).replace("{t}", String(rounds.length))}</Text>
              {!!x.drawing && <DrawingView data={x.drawing} size={180} />}
              <Text style={styles.rowLine}>
                <Text style={styles.rowWho}>{drewName}: </Text>
                {t.liveDrawAnswer.replace("{w}", word(i))}
              </Text>
              <Text style={styles.rowLine}>
                <Text style={styles.rowWho}>{guessName}: </Text>
                {x.guess || "—"}
              </Text>
              {right && <Text style={styles.correct}>{t.liveDrawCorrect}</Text>}
            </View>
          );
        })}
      </>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  score: { fontFamily: fonts.scriptBold, fontSize: 44, lineHeight: 56, paddingHorizontal: 20, letterSpacing: 3, color: C.pinkText, textAlign: "center" },
  verdict: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 23, color: C.ink, textAlign: "center" },
  row: { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.cardBorder, paddingVertical: 11, paddingHorizontal: 14, gap: 3 },
  rowSame: { backgroundColor: "#FFF6F7", borderColor: C.pinkDeep },
  rowQ: { fontFamily: fonts.bodyExtraBold, fontSize: 14, color: C.pinkText, marginBottom: 2 },
  rowLine: { fontFamily: fonts.bodyRegular, fontSize: 15.5, lineHeight: 22, color: C.ink },
  rowWho: { fontFamily: fonts.bodyExtraBold, fontSize: 14, color: C.inkSoft },
  correct: { fontFamily: fonts.bodyExtraBold, fontSize: 14, color: C.pinkText },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { fontFamily: fonts.bodyBold, fontSize: 14.5, color: C.ink, backgroundColor: C.pink, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, overflow: "hidden" },
  chipThem: { backgroundColor: "#E7EFE2" },
  storyText: { fontFamily: fonts.bodyRegular, fontSize: 18, lineHeight: 30, color: C.ink },
  storyThem: { color: "#5E8152" },
  legend: { fontFamily: fonts.bodyExtraBold, fontSize: 13.5, color: C.ink, textAlign: "center" },
  copyBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6, alignSelf: "center" },
  copyLabel: { fontFamily: fonts.bodyBold, fontSize: 15, color: C.pinkText },
});
