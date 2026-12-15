import { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, Pressable, Image, ActivityIndicator, StyleSheet } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Camera, ImagePlus, X } from "lucide-react-native";
import { C, fonts } from "../lib/theme";
import { pickPagePhoto, photoSource } from "../lib/pagePhoto";

/* The photo on a diary page (build 65+): the picker while writing, the photo
   once the page is saved, and the hook that fetches a day's photos. */

const draftKey = (spaceId, dateIso) => `futari_draft_photo_${spaceId || "none"}_${dateIso}`;

/** The photo chosen for today's draft, kept on the phone until the page is saved. */
export function useDraftPhoto(spaceId, dateIso) {
  const [photo, setPhotoState] = useState(null);
  const key = draftKey(spaceId, dateIso);
  const keyRef = useRef(key);
  keyRef.current = key;
  useEffect(() => {
    let live = true;
    setPhotoState(null);
    AsyncStorage.getItem(key)
      .then((data) => {
        if (live && data && data.startsWith("/9j/")) setPhotoState(data);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [key]);
  const setPhoto = useCallback((data) => {
    setPhotoState(data || null);
    if (data) AsyncStorage.setItem(keyRef.current, data).catch(() => {});
    else AsyncStorage.removeItem(keyRef.current).catch(() => {});
  }, []);
  return [photo, setPhoto];
}

/**
 * A day's photos from the server: { mine, partner, keep, expiresAt }.
 * `reloadKey` refetches (e.g. after the page is opened). Errors leave it empty:
 * a missing photo must never break the page around it.
 */
export function usePagePhotos(api, spaceId, dateIso, { enabled = true, reloadKey = 0 } = {}) {
  const [state, setState] = useState(null);
  useEffect(() => {
    if (!enabled || !spaceId || !dateIso) {
      setState(null);
      return undefined;
    }
    let live = true;
    api
      .getPhotos(spaceId, dateIso)
      .then((res) => {
        if (live) setState(res || null);
      })
      .catch(() => {
        if (live) setState(null);
      });
    return () => {
      live = false;
    };
  }, [api, spaceId, dateIso, enabled, reloadKey]);
  return [state, setState];
}

/** While writing: "Add a photo", or the chosen photo with a remove button. */
export function PhotoPicker({ t, photo, onChange, onError, freeNote, theme }) {
  const [busy, setBusy] = useState(false);
  const choose = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const picked = await pickPagePhoto();
      if (picked?.data) onChange(picked.data);
    } catch (err) {
      onError?.(err?.message === "PHOTO_UNAVAILABLE" ? t.pxPhotoUnavailable : t.pxPhotoPickFailed);
    } finally {
      setBusy(false);
    }
  };

  const themeTag = theme ? <ThemeTag t={t} theme={theme} /> : null;

  if (photo) {
    return (
      <View style={styles.chosenWrap}>
        {themeTag}
        <View>
          <Image source={photoSource(photo)} style={styles.photo} resizeMode="cover" accessibilityLabel={t.pxPhotoLabel} />
          <Pressable onPress={() => onChange(null)} style={styles.remove} hitSlop={10} accessibilityRole="button" accessibilityLabel={t.pxPhotoRemove}>
            <X size={16} color="#fff" />
          </Pressable>
        </View>
        <Pressable onPress={choose} style={styles.change} accessibilityRole="button">
          <Text style={styles.changeLabel}>{t.pxPhotoChange}</Text>
        </Pressable>
        {!!freeNote && <Text style={styles.note}>{freeNote}</Text>}
      </View>
    );
  }

  return (
    <View style={styles.chosenWrap}>
      {themeTag}
      <Pressable onPress={choose} disabled={busy} style={styles.add} accessibilityRole="button">
        {busy ? <ActivityIndicator color={C.pinkText} /> : <ImagePlus size={19} color={C.pinkText} />}
        <Text style={styles.addLabel}>{t.pxPhotoAdd}</Text>
      </Pressable>
    </View>
  );
}

/** "Today's photo theme: the cutest thing you saw today". */
export function ThemeTag({ t, theme }) {
  return (
    <View style={styles.theme}>
      <Camera size={15} color={C.pinkText} style={{ marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        <Text style={styles.themeLabel}>{t.ptLabel}</Text>
        <Text style={styles.themeText}>{theme}</Text>
      </View>
    </View>
  );
}

/** A photo on a saved or opened page. */
export function PhotoCard({ data, t, caption, theme }) {
  if (!data) return null;
  return (
    <View style={styles.card}>
      {!!theme && <ThemeTag t={t} theme={theme} />}
      <Image source={photoSource(data)} style={styles.photo} resizeMode="cover" accessibilityLabel={t.pxPhotoLabel} />
      {!!caption && <Text style={styles.note}>{caption}</Text>}
    </View>
  );
}

/** "This photo goes on <date>" on the free plan; nothing when it is kept. */
export function photoExpiryNote(t, lang, photos) {
  if (!photos || photos.keep !== false || !photos.expiresAt) return "";
  let when = "";
  try {
    when = new Date(photos.expiresAt).toLocaleDateString(lang, { month: "short", day: "numeric" });
  } catch {
    when = new Date(photos.expiresAt).toISOString().slice(0, 10);
  }
  return t.pxPhotoExpires.replace("{d}", when);
}

const styles = StyleSheet.create({
  add: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 14, borderRadius: 16, borderWidth: 1.5, borderStyle: "dashed", borderColor: C.pinkDeep, backgroundColor: C.card },
  addLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 15, color: C.pinkText },
  chosenWrap: { gap: 6 },
  card: { gap: 6 },
  photo: { width: "100%", aspectRatio: 4 / 3, borderRadius: 16, backgroundColor: "#EFE6D6" },
  remove: { position: "absolute", top: 10, right: 10, width: 30, height: 30, borderRadius: 999, backgroundColor: "rgba(40,30,20,0.6)", alignItems: "center", justifyContent: "center" },
  change: { alignSelf: "center", paddingVertical: 6, paddingHorizontal: 12 },
  changeLabel: { fontFamily: fonts.bodyBold, fontSize: 14, color: C.inkSoft },
  theme: { flexDirection: "row", alignItems: "flex-start", gap: 7, paddingHorizontal: 2 },
  themeText: { fontFamily: fonts.bodyBold, fontSize: 14, lineHeight: 20, color: C.ink },
  themeLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 12.5, color: C.pinkText },
  note: { fontFamily: fonts.bodyRegular, fontSize: 12.5, lineHeight: 18, color: C.inkSoft, textAlign: "center" },
});
