import { useEffect, useRef, useState } from "react";
import { View, Text, Pressable, Platform, StyleSheet } from "react-native";
import { Share2, LayoutGrid } from "lucide-react-native";
import { DrawingView } from "./DrawPad";
import { PlayButton } from "./PlayShell";
import { C, fonts } from "../../lib/theme";
import { useApp } from "../../lib/appState";
import { shareCardImage } from "../../lib/play/share";
import { track } from "../../lib/analytics";
import { EV } from "../../lib/events";

/* Two portraits side by side ("A drew B", "B drew A"), with a way to share
   them as one picture and to put either one on the Home Screen widget.
   `drawings` is a list of { data, caption }; `autoWidget` is off when an old
   result is reopened from the history. */
export default function PortraitResult({ drawings, autoWidget = true }) {
  const { t, putPortraitOnWidget, widgetMode } = useApp();
  const shot = useRef(null);
  const one = [useRef(null), useRef(null)];
  const [note, setNote] = useState(null);
  const [busy, setBusy] = useState(false);
  const canWidget = Platform.OS === "ios" && !!putPortraitOnWidget;
  const list = drawings.filter((d) => d && d.data).slice(0, 2);

  const share = async () => {
    try {
      const ok = await shareCardImage(shot, { dialogTitle: t.plShare });
      if (!ok) setNote(t.shareUnavailable);
      else track(EV.GAME_SHARED, { game: "portrait", as: "image" });
    } catch {
      setNote(t.shareFailed);
    }
  };

  const toWidget = async (k) => {
    if (busy) return;
    setBusy(true);
    try {
      await putPortraitOnWidget(one[k], list[k].caption);
      setNote(t.ptWidgetDone);
      track(EV.GAME_SHARED, { game: "portrait", as: "widget" });
    } catch {
      setNote(t.ptWidgetFail);
    } finally {
      setBusy(false);
    }
  };

  // The widget already shows portraits: the newest one replaces it on its own
  // (once the drawing has rendered, so the capture isn't blank).
  const auto = useRef(false);
  useEffect(() => {
    if (auto.current || !autoWidget || !canWidget || widgetMode !== "portrait" || !list.length) return undefined;
    const timer = setTimeout(() => {
      auto.current = true;
      putPortraitOnWidget(one[0], list[0].caption)
        .then(() => setNote(t.ptWidgetAuto))
        .catch(() => {});
    }, 600);
    return () => clearTimeout(timer);
  }, [list.length]); // eslint-disable-line

  if (!list.length) return <Text style={styles.note}>{t.ptNothing}</Text>;

  return (
    <View style={{ gap: 14 }}>
      <View ref={shot} collapsable={false} style={styles.sheet}>
        <View style={styles.row}>
          {list.map((d, k) => (
            <View key={k} style={styles.cell}>
              <View ref={one[k]} collapsable={false} style={styles.capture}>
                <DrawingView data={d.data} size={list.length > 1 ? 150 : 240} />
              </View>
              <Text style={styles.caption} numberOfLines={2}>{d.caption}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.brand}>Futari</Text>
      </View>
      {canWidget &&
        list.map((d, k) => (
          <Pressable key={k} onPress={() => toWidget(k)} disabled={busy} style={[styles.widgetBtn, busy && { opacity: 0.5 }]} accessibilityRole="button">
            <LayoutGrid size={16} color={C.pinkText} />
            <Text style={styles.widgetLabel} numberOfLines={1}>{t.ptToWidget.replace("{c}", d.caption)}</Text>
          </Pressable>
        ))}
      {!!note && <Text style={styles.note}>{note}</Text>}
      <PlayButton label={t.plShare} onPress={share} tone="ghost" icon={<Share2 size={18} color={C.pinkText} />} />
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: C.card, borderRadius: 20, padding: 12, gap: 6, alignItems: "center" },
  row: { flexDirection: "row", gap: 10, justifyContent: "center" },
  cell: { alignItems: "center", gap: 6, maxWidth: 240 },
  capture: { backgroundColor: "#fff", borderRadius: 18 },
  caption: { fontFamily: fonts.bodyExtraBold, fontSize: 13.5, color: C.ink, textAlign: "center" },
  brand: { fontFamily: fonts.scriptBold, fontSize: 18, lineHeight: 26, paddingHorizontal: 6, color: C.pinkText },
  widgetBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: C.pinkDeep, backgroundColor: C.card },
  widgetLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 14.5, color: C.pinkText, flexShrink: 1 },
  note: { fontFamily: fonts.bodyBold, fontSize: 14.5, lineHeight: 21, color: C.inkSoft, textAlign: "center" },
});
