import { useEffect, useRef, useState } from "react";
import { View, Text, Image, Pressable, ScrollView, Animated, Easing, StyleSheet } from "react-native";
import { Redirect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Bell, Check } from "lucide-react-native";
import { useAuth } from "../lib/auth";
import { useApp } from "../lib/appState";
import { C, fonts } from "../lib/theme";
import { enableReminderLocal } from "../lib/reminder";
import { notificationAccess } from "../lib/pushNotifications";
import { inviteScreenSeen, markFirstStepsDone } from "../lib/onboarding";
import { saveAcquisitionSource } from "../lib/play/store";
import { track, setPersonProperties } from "../lib/analytics";
import { EV } from "../lib/events";

/* Right after the first page is saved (build 67): the two questions that used
   to come before the account — the daily reminder, and where they heard of
   us — now asked once there is a page to be reminded about. Then the partner
   invite, which is what turns a diary into Futari. */

const STEPS = ["notify", "source"];
const SOURCES = ["tiktok", "instagram", "youtube", "x", "appstore", "friend", "partner", "other"];

export default function FirstSteps() {
  const { isSignedIn, isLoaded } = useAuth();
  const { t } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;
  const id = STEPS[step];

  useEffect(() => {
    track(EV.ONBOARDING_STEP_VIEWED, { step: `after_save_${id}`, step_index: step });
  }, [id]); // eslint-disable-line

  const finish = async () => {
    await markFirstStepsDone();
    const seen = await inviteScreenSeen();
    router.replace(seen ? "/(tabs)/home" : "/invite");
  };

  const next = () => {
    if (step >= STEPS.length - 1) return finish();
    Animated.timing(fade, { toValue: 0, duration: 140, useNativeDriver: true }).start(() => {
      setStep(step + 1);
      Animated.timing(fade, { toValue: 1, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    });
  };

  // Notifications already allowed (a reinstall): switch the reminder on, move on.
  useEffect(() => {
    if (id !== "notify") return;
    notificationAccess().then(async (access) => {
      if (access !== "granted") return;
      await enableReminderLocal({ t, source: "first_steps_already" });
      next();
    });
  }, [id]); // eslint-disable-line

  if (!isLoaded) return <View style={styles.screen} />;
  if (!isSignedIn) return <Redirect href="/" />;

  const notify = async (provisional) => {
    if (busy) return;
    setBusy(true);
    try {
      await enableReminderLocal({ t, provisional, source: provisional ? "first_steps_later" : "first_steps" });
    } finally {
      setBusy(false);
      next();
    }
  };

  const pickSource = (source) => {
    if (source) {
      saveAcquisitionSource(source);
      track(EV.ACQ_SOURCE_PICKED, { source });
      setPersonProperties({ acquisition_source: source });
    } else {
      track(EV.ACQ_SOURCE_PICKED, { source: "skipped" });
    }
    next();
  };

  let body;
  let footer;
  if (id === "notify") {
    body = (
      <View style={styles.center}>
        <View style={styles.doneRow}>
          <Check size={16} color="#5E7F55" />
          <Text style={styles.doneText}>{t.fsSaved}</Text>
        </View>
        <View style={styles.bellCircle}>
          <Bell size={26} color={C.pinkText} />
        </View>
        <Text style={styles.title}>{t.obNotifTitle}</Text>
        <Text style={styles.body}>{t.obNotifBody}</Text>
        <View style={styles.banner}>
          <Image source={require("../assets/icon.png")} style={styles.bannerIcon} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={styles.bannerApp}>FUTARI</Text>
              <Text style={styles.bannerTime}>{t.obNotifNow}</Text>
            </View>
            <Text style={styles.bannerTitle}>{t.notifPromptTitle}</Text>
            <Text style={styles.bannerBody} numberOfLines={2}>{t.obPrompt}</Text>
          </View>
        </View>
      </View>
    );
    footer = (
      <>
        <Pressable onPress={() => notify(false)} style={[styles.primary, busy && { opacity: 0.6 }]} accessibilityRole="button">
          <Bell size={16} color="#fff" />
          <Text style={styles.primaryLabel}>{t.obNotifCta}</Text>
        </Pressable>
        <Pressable onPress={() => notify(true)} style={styles.textBtn} hitSlop={8} accessibilityRole="button">
          <Text style={styles.textBtnLabel}>{t.obNotifLater}</Text>
        </Pressable>
      </>
    );
  } else {
    body = (
      <View style={{ gap: 14 }}>
        <Text style={styles.title}>{t.obSrcTitle}</Text>
        <Text style={styles.body}>{t.obSrcBody}</Text>
        <View style={styles.srcGrid}>
          {SOURCES.map((s) => (
            <Pressable key={s} onPress={() => pickSource(s)} style={({ pressed }) => [styles.srcChip, pressed && styles.srcChipOn]} accessibilityRole="button">
              <Text style={styles.srcLabel}>{t.obSrc[s]}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    );
    footer = (
      <Pressable onPress={() => pickSource(null)} style={styles.textBtn} hitSlop={8} accessibilityRole="button">
        <Text style={styles.textBtnLabel}>{t.obSrcSkip}</Text>
      </Pressable>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <Animated.View style={{ flex: 1, opacity: fade }}>
        <ScrollView contentContainerStyle={[styles.content, { justifyContent: "center" }]}>{body}</ScrollView>
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>{footer}</View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.paper },
  content: { flexGrow: 1, paddingHorizontal: 28, paddingTop: 20, paddingBottom: 24, maxWidth: 480, width: "100%", alignSelf: "center" },
  center: { alignItems: "center", gap: 14 },
  footer: { paddingHorizontal: 28, paddingTop: 8, gap: 4, maxWidth: 480, width: "100%", alignSelf: "center" },
  doneRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 6 },
  doneText: { fontFamily: fonts.bodyBold, fontSize: 14.5, color: "#5E7F55" },
  title: { fontFamily: fonts.scriptBold, fontSize: 36, lineHeight: 46, paddingTop: 4, paddingRight: 12, color: C.ink, textAlign: "center" },
  body: { fontFamily: fonts.bodyRegular, fontSize: 15.5, lineHeight: 24, color: C.inkSoft, textAlign: "center", maxWidth: 340, alignSelf: "center" },
  bellCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: C.pink, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  banner: { flexDirection: "row", gap: 10, alignItems: "flex-start", backgroundColor: "rgba(255,255,255,0.92)", borderRadius: 18, padding: 12, width: "100%", maxWidth: 360, marginTop: 14, borderWidth: 1, borderColor: "rgba(120,100,70,0.08)" },
  bannerIcon: { width: 34, height: 34, borderRadius: 8 },
  bannerApp: { fontFamily: fonts.bodyBold, fontSize: 12, letterSpacing: 0.5, color: C.inkSoft },
  bannerTime: { fontFamily: fonts.bodyRegular, fontSize: 12, color: C.inkSoft },
  bannerTitle: { fontFamily: fonts.bodyExtraBold, fontSize: 15, color: C.ink, marginTop: 2 },
  bannerBody: { fontFamily: fonts.bodyRegular, fontSize: 14.5, lineHeight: 19, color: C.ink },
  primary: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: C.pinkDeep, borderRadius: 999, paddingVertical: 16 },
  primaryLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 16, color: "#fff" },
  textBtn: { alignItems: "center", paddingVertical: 12 },
  textBtnLabel: { fontFamily: fonts.bodyBold, fontSize: 15.5, color: C.inkSoft },
  srcGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "center", marginTop: 6 },
  srcChip: { paddingVertical: 13, paddingHorizontal: 18, borderRadius: 999, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.cardBorder },
  srcChipOn: { borderColor: C.pinkDeep, backgroundColor: "#FFF6F7" },
  srcLabel: { fontFamily: fonts.bodyBold, fontSize: 16, color: C.ink },
});
