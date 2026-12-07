import { Platform, PixelRatio } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { captureRef } from "react-native-view-shot";

/* A 10-second portrait on the Home Screen. The drawing is rendered to a PNG on
   this phone and copied into the app group's shared folder, where the widget
   extension can read it; only the file's address and a caption cross over in
   the widget's props (see lib/widgets.js, mode "portrait"). Nothing is uploaded. */

const KEY = "futari_widget_portrait";
const GROUP = "group.com.futarimobile.app";

export async function getWidgetPortrait() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const p = raw ? JSON.parse(raw) : null;
    return p && typeof p.uri === "string" ? p : null;
  } catch {
    return null;
  }
}

/** Saves the drawing shown in `viewRef`. Resolves to { uri, label } or throws UNAVAILABLE. */
export async function saveWidgetPortrait(viewRef, label) {
  if (Platform.OS !== "ios") throw new Error("UNAVAILABLE");
  const { File, Directory, Paths } = require("expo-file-system");
  // expo-widgets' own shared folder is the one the widget extension is set up
  // to read; the entitlement-based app-group lookup can come back empty.
  let shared = null;
  try {
    const dir = require("expo-widgets").widgetsDirectory;
    if (dir) shared = new Directory(dir);
  } catch {
    shared = null;
  }
  if (!shared) shared = Paths.appleSharedContainers?.[GROUP] || null;
  if (!shared) throw new Error("UNAVAILABLE");
  if (!shared.exists) shared.create({ intermediates: true, idempotent: true });
  // view-shot's width/height are points and it renders at the screen's scale,
  // so 600 here would make an 1800px image on a 3x phone. WidgetKit refuses to
  // draw images that large and the widget silently stays empty, so ask for
  // about 500 real pixels.
  const side = Math.round(500 / (PixelRatio.get() || 1));
  const tmp = await captureRef(viewRef, { format: "png", quality: 1, width: side, height: side, result: "tmpfile" });
  const src = new File(tmp.startsWith("file://") ? tmp : `file://${tmp}`);
  // A new name each time, so the widget never shows a cached older picture.
  const dest = new File(shared, `portrait-${Date.now()}.png`);
  src.copy(dest);
  const old = await getWidgetPortrait();
  if (old?.uri && old.uri !== dest.uri) {
    try {
      new File(old.uri).delete();
    } catch {
      // Already gone.
    }
  }
  const saved = { uri: dest.uri, label: String(label || "").slice(0, 40) };
  await AsyncStorage.setItem(KEY, JSON.stringify(saved));
  return saved;
}
