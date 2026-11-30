import { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { Share2, RefreshCw, Play } from "lucide-react-native";
import PlayShell, { PlayButton } from "../../components/play/PlayShell";
import DrawPad from "../../components/play/DrawPad";
import { C, fonts } from "../../lib/theme";
import { useApp } from "../../lib/appState";
import { shareCardImage } from "../../lib/play/share";
import { track } from "../../lib/analytics";
import { EV } from "../../lib/events";

/* 10-second portrait: draw your partner's face before the time runs out.
   The pad locks at zero; the drawing can be shared as an image. */

const SECONDS = 10;

export default function Portrait() {
  const { t, showToast } = useApp();
  const [phase, setPhase] = useState("ready"); // ready | drawing | done
  const [left, setLeft] = useState(SECONDS);
  const [round, setRound] = useState(0);
  const pad = useRef(null);
  const shot = useRef(null);

  useEffect(() => {
    if (phase !== "drawing") return undefined;
    const ends = Date.now() + SECONDS * 1000;
    const timer = setInterval(() => {
      const s = Math.max(0, Math.ceil((ends - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) {
        clearInterval(timer);
        setPhase("done");
        track(EV.GAME_FINISHED, { game: "portrait" });
      }
    }, 100);
    return () => clearInterval(timer);
  }, [phase]);

  const start = () => {
    pad.current?.clear();
    setRound((r) => r + 1);
    setLeft(SECONDS);
    setPhase("drawing");
  };

  const share = async () => {
    try {
      const ok = await shareCardImage(shot, { dialogTitle: t.plShare });
      if (!ok) showToast(t.shareUnavailable, "info");
    } catch {
      showToast(t.shareFailed, "info");
    }
  };

  const footer =
    phase === "ready" ? (
      <PlayButton label={t.portraitStart} onPress={start} icon={<Play size={18} color="#fff" />} />
    ) : phase === "done" ? (
      <>
        <PlayButton label={t.plShare} onPress={share} icon={<Share2 size={18} color="#fff" />} />
        <PlayButton label={t.portraitAgain} onPress={start} tone="ghost" icon={<RefreshCw size={18} color={C.pinkText} />} />
      </>
    ) : null;

  return (
    <PlayShell title={t.gPortraitName} sub={t.portraitHint} footer={footer} scroll={false}>
      <Text style={styles.timer}>{phase === "done" ? t.portraitDone : t.portraitTime.replace("{s}", String(left))}</Text>
      <View style={{ alignItems: "center" }}>
        <View ref={shot} collapsable={false} style={styles.frame}>
          <DrawPad key={round} ref={pad} size={300} disabled={phase !== "drawing"} />
        </View>
      </View>
    </PlayShell>
  );
}

const styles = StyleSheet.create({
  timer: { fontFamily: fonts.scriptBold, fontSize: 40, lineHeight: 52, paddingHorizontal: 10, color: C.pinkText, textAlign: "center" },
  frame: { padding: 8, backgroundColor: C.card, borderRadius: 20 },
});
