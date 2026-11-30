import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { View, PanResponder, StyleSheet } from "react-native";
import Svg, { Path } from "react-native-svg";
import { C } from "../../lib/theme";

/* A square drawing pad. Strokes are kept as SVG path data in a 300×300 space,
   so a drawing can be sent as a short string and redrawn at any size on the
   other phone (see DrawingView). */

const SIZE = 300;

function toPathData(strokes) {
  return strokes
    .filter((s) => s.length)
    .map((s) => `M${s[0][0]} ${s[0][1]}` + s.slice(1).map(([x, y]) => ` L${x} ${y}`).join(""))
    .join(" ");
}

const DrawPad = forwardRef(function DrawPad({ disabled = false, size = 300, color = C.ink }, ref) {
  const [strokes, setStrokes] = useState([]);
  const current = useRef(null);
  // The responder is made once; read `disabled` through a ref so it can change.
  const off = useRef(disabled);
  off.current = disabled;
  const scale = SIZE / size;

  useImperativeHandle(ref, () => ({
    clear: () => setStrokes([]),
    pathData: () => {
      let s = strokes;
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
    },
    isEmpty: () => !strokes.some((s) => s.length > 1),
  }));

  const point = (e) => {
    const { locationX, locationY } = e.nativeEvent;
    const x = Math.round(Math.max(0, Math.min(size, locationX)) * scale);
    const y = Math.round(Math.max(0, Math.min(size, locationY)) * scale);
    return [x, y];
  };

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !off.current,
      onMoveShouldSetPanResponder: () => !off.current,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        current.current = [point(e)];
        setStrokes((s) => [...s, current.current]);
      },
      onPanResponderMove: (e) => {
        if (!current.current || off.current) return;
        const p = point(e);
        const last = current.current[current.current.length - 1];
        if (Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) < 3) return;
        current.current.push(p);
        setStrokes((s) => [...s.slice(0, -1), [...current.current]]);
      },
      onPanResponderRelease: () => {
        current.current = null;
      },
    })
  ).current;

  return (
    <View style={[styles.pad, { width: size, height: size }]} {...responder.panHandlers}>
      <Svg width={size} height={size} viewBox={`0 0 ${SIZE} ${SIZE}`}>
        <Path d={toPathData(strokes) || "M0 0"} stroke={color} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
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
  pad: { backgroundColor: "#fff", borderRadius: 18, borderWidth: 1.5, borderColor: C.cardBorder, overflow: "hidden", alignSelf: "center" },
});
