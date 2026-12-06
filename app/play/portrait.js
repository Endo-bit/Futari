import { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { RefreshCw, Play, Zap } from "lucide-react-native";
import PlayShell, { PlayButton, playStyles } from "../../components/play/PlayShell";
import DrawPad, { compactPathData } from "../../components/play/DrawPad";
import PortraitResult from "../../components/play/PortraitResult";
import { C, fonts } from "../../lib/theme";
import { useApp } from "../../lib/appState";
import { track } from "../../lib/analytics";
import { EV } from "../../lib/events";

/* 10-second portrait on one phone: the first person draws the second, passes
   the phone, the second draws the first — 10 seconds each, the pad locks at
   zero. Both drawings come out side by side, to share or put on the widget.
   (On two phones at once, it's the Live game "portrait".) */

const SECONDS = 10;

export default function Portrait() {
  const router = useRouter();
  const { t } = useApp();
  const [turn, setTurn] = useState(0); // 0: first person draws, 1: second
  const [phase, setPhase] = useState("ready"); // ready | drawing | done
  const [left, setLeft] = useState(SECONDS);
  const [round, setRound] = useState(0);
  const [drawings, setDrawings] = useState([null, null]);
  const strokes = useRef([]);

  useEffect(() => {
    if (phase !== "drawing") return undefined;
    const ends = Date.now() + SECONDS * 1000;
    const timer = setInterval(() => {
      const s = Math.max(0, Math.ceil((ends - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) {
        clearInterval(timer);
        const data = compactPathData(strokes.current);
        setDrawings((d) => d.map((x, i) => (i === turn ? data : x)));
        if (turn === 0) {
          setTurn(1);
          setPhase("ready");
        } else {
          setPhase("done");
          track(EV.GAME_FINISHED, { game: "portrait" });
        }
      }
    }, 100);
    return () => clearInterval(timer);
  }, [phase, turn]);

  const start = () => {
    strokes.current = [];
    setRound((r) => r + 1);
    setLeft(SECONDS);
    setPhase("drawing");
  };

  const again = () => {
    setDrawings([null, null]);
    setTurn(0);
    setPhase("ready");
    setLeft(SECONDS);
  };

  const p1 = t.relayP1;
  const p2 = t.relayP2;
  const drawer = turn === 0 ? p1 : p2;
  const model = turn === 0 ? p2 : p1;

  if (phase === "done") {
    return (
      <PlayShell
        title={t.gPortraitName}
        footer={<PlayButton label={t.portraitAgain} onPress={again} icon={<RefreshCw size={18} color="#fff" />} />}
      >
        <Text style={playStyles.kicker}>{t.portraitDone}</Text>
        <PortraitResult
          drawings={[
            { data: drawings[0], caption: t.ptDrew.replace("{a}", p1).replace("{b}", p2) },
            { data: drawings[1], caption: t.ptDrew.replace("{a}", p2).replace("{b}", p1) },
          ]}
        />
      </PlayShell>
    );
  }

  const footer =
    phase === "ready" ? (
      <>
        <PlayButton label={turn === 0 ? t.portraitStart : t.ptStartSecond} onPress={start} icon={<Play size={18} color="#fff" />} />
        {turn === 0 && (
          <PlayButton label={t.ptLive} onPress={() => router.push({ pathname: "/play/live", params: { kind: "portrait" } })} tone="ghost" icon={<Zap size={18} color={C.pinkText} />} />
        )}
      </>
    ) : null;

  return (
    <PlayShell title={t.gPortraitName} sub={phase === "ready" ? (turn === 0 ? t.ptOneHint : t.ptPass.replace("{p}", p2)) : null} footer={footer} scroll={false}>
      <Text style={styles.who}>{t.ptTurn.replace("{a}", drawer).replace("{b}", model)}</Text>
      <Text style={styles.timer}>{t.portraitTime.replace("{s}", String(left))}</Text>
      <View style={{ alignItems: "center" }}>
        <View style={styles.frame}>
          <DrawPad key={round} size={300} disabled={phase !== "drawing"} onChange={(s) => (strokes.current = s)} />
        </View>
      </View>
    </PlayShell>
  );
}

const styles = StyleSheet.create({
  who: { fontFamily: fonts.bodyExtraBold, fontSize: 16, color: C.ink, textAlign: "center" },
  timer: { fontFamily: fonts.scriptBold, fontSize: 40, lineHeight: 52, paddingHorizontal: 10, color: C.pinkText, textAlign: "center" },
  frame: { padding: 8, backgroundColor: C.card, borderRadius: 20 },
});
