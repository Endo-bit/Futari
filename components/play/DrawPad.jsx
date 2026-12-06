import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { View, PanResponder, StyleSheet } from "react-native";
import Svg, { Path } from "react-native-svg";
import { C } from "../../lib/theme";

/* A square drawing pad. Strokes are kept as SVG path data in a 300×300 space,
   so a drawing can be sent as a short string and redrawn at any size on the
   other phone (see DrawingView). */

const SIZE = 300;

function toPathData(strokes) {
  return strokes
    .filter((s) => Array.isArray(s) && s.length)
    .map((s) => `M${s[0][0]} ${s[0][1]}` + s.slice(1).map(([x, y]) => ` L${x} ${y}`).join(""))
    .join(" ");
}

/** Path data for a list of strokes, thinned until it fits a room message. */
export function compactPathData(strokes) {
  let s = (strokes || []).filter((st) => Array.isArray(st) && st.length);
  let d = toPathData(s);
  for (let pass = 0; d.length > 55000 && pass < 6; pass++) {
    s = s.map((st) => st.filter((_, i) => i % 2 === 0 || i === st.length - 1));
    d = toPathData(s);
  }
  // Still too long (thousands of tiny strokes): keep the first ones.
  while (d.length > 55000 && s.length > 1) {
    s = s.slice(0, Math.floor(s.length * 0.8));
    d = toPathData(s);
  }
  return d;
}

const DrawPad = forwardRef(function DrawPad({ disabled = false, size = 300, color = C.ink, onChange }, ref) {
  const [strokes, setStrokes] = useState([]);
  const current = useRef(null);
  // The responder is made once; read `disabled` through a ref so it can change.
  const off = useRef(disabled);
  off.current = disabled;
  const sizeRef = useRef(size);
  sizeRef.current = size;

  // Let the parent keep the latest drawing even after this pad unmounts.
  const strokesRef = useRef(strokes);
  strokesRef.current = strokes;
  useEffect(() => {
    if (onChange) onChange(strokes);
  }, [strokes]); // eslint-disable-line

  useImperativeHandle(ref, () => ({
    clear: () => setStrokes([]),
    pathData: () => compactPathData(strokesRef.current),
    isEmpty: () => !strokesRef.current.some((s) => s.length > 1),
  }));

  const point = (e) => {
    const sz = sizeRef.current;
    const scale = SIZE / sz;
    const { locationX, locationY } = e.nativeEvent || {};
    const x = Math.round(Math.max(0, Math.min(sz, Number(locationX) || 0)) * scale);
    const y = Math.round(Math.max(0, Math.min(sz, Number(locationY) || 0)) * scale);
    return [x, y];
  };

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !off.current,
      onMoveShouldSetPanResponder: () => !off.current,
      onPanResponderTerminationRequest: () => false,
      // State updaters run later, at render time — by then the finger may be
      // up and `current` gone. Copy the stroke first; never read the ref inside
      // an updater (doing so crashed the app on a quick tap or flick).
      onPanResponderGrant: (e) => {
        if (off.current) return;
        const stroke = [point(e)];
        current.current = stroke;
        setStrokes((s) => [...s, [...stroke]]);
      },
      onPanResponderMove: (e) => {
        const stroke = current.current;
        if (!stroke || off.current) return;
        const p = point(e);
        const last = stroke[stroke.length - 1];
        if (Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) < 3) return;
        if (stroke.length >= 1500) return; // a single endless scribble: stop growing it
        stroke.push(p);
        const copy = [...stroke];
        setStrokes((s) => (s.length ? [...s.slice(0, -1), copy] : [copy]));
      },
      onPanResponderRelease: () => {
        current.current = null;
      },
      onPanResponderTerminate: () => {
        current.current = null;
      },
    })
  ).current;

  return (
    <View style={[styles.pad, { width: size, height: size }]} {...responder.panHandlers}>
      {/* Touches go to the pad itself, so locationX/Y are always pad-relative. */}
      <View pointerEvents="none">
        <Svg width={size} height={size} viewBox={`0 0 ${SIZE} ${SIZE}`}>
          <Path d={toPathData(strokes) || "M0 0"} stroke={color} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </View>
    </View>
  );
});

export default DrawPad;

/** Draws a path string made by DrawPad. */
export function DrawingView({ data, size = 260 }) {
  return (
    <View style={[styles.pad, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox={`0 0 ${SIZE} ${SIZE}`}>
        <Path d={data || "M0 0"} stroke={C.ink} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { backgroundColor: "#fff", borderRadius: 18, borderWidth: 1.5, borderColor: C.cardBorder, overflow: "hidden", alignSelf: "center", userSelect: "none" },
});
