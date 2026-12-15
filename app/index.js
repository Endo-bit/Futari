import { useEffect, useState } from "react";
import { View, Text, Image, Pressable, ScrollView, StyleSheet } from "react-native";
import { Redirect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../lib/auth";
import SignInSheet from "../components/auth/SignInSheet";
import { Heart } from "lucide-react-native";
import { C, fonts } from "../lib/theme";
import { useApp } from "../lib/appState";
import { isoOf } from "../lib/format";
import { inviteScreenSeen, lastWrittenDay, markFirstStepsDone } from "../lib/onboarding";
import { track } from "../lib/analytics";
import { EV } from "../lib/events";

/* First run, before any account exists (build 67).

   One screen: what Futari is, and the way in. Until build 66 there were six
   (the idea, a practice answer, a stand-in partner, where you heard of us,
   reminders, then the account) — long enough that many left before reaching
   the account. Now the account comes first, and right after it the real
   thing: Today, where answering the day's one question is enough to save a
   page. Reminders and "where did you hear about us" follow that first save
   (app/first-steps.js), then the partner invite.

   The full walkthrough over the real app still exists, replayed from Settings. */

function PrimaryButton({ label, onPress }) {
  return (
    <Pressable onPress={onPress} style={styles.primary} accessibilityRole="button">
      <Text style={styles.primaryLabel}>{label}</Text>
    </Pressable>
  );
}

function TextButton({ label, onPress }) {
  return (
    <Pressable onPress={onPress} style={styles.textBtn} hitSlop={8} accessibilityRole="button">
      <Text style={styles.textBtnLabel}>{label}</Text>
    </Pressable>
  );
}

export default function Onboarding() {
  const { isSignedIn, isLoaded } = useAuth();
  const { t } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState("signUp");
  const [inviteSeen, setInviteSeen] = useState(null);
  const [lastDay, setLastDay] = useState(undefined);

  useEffect(() => {
    if (isLoaded && !isSignedIn) track(EV.ONBOARDING_STEP_VIEWED, { step: "hello", step_index: 0 });
  }, [isLoaded, isSignedIn]);

  useEffect(() => {
    if (!isSignedIn) return;
    inviteScreenSeen().then(setInviteSeen);
    lastWrittenDay().then((d) => {
      // Someone who has written before (an update, or a sign-in on a phone they
      // used) has been through the first steps; only a brand-new writer sees them.
      if (d) markFirstStepsDone();
      setLastDay(d);
    });
  }, [isSignedIn]);

  if (!isLoaded) return <View style={{ flex: 1, backgroundColor: C.paper }} />;
  if (isSignedIn) {
    if (inviteSeen === null || lastDay === undefined) return <View style={{ flex: 1, backgroundColor: C.paper }} />;
    const wroteToday = lastDay === isoOf(new Date());
    // Today first, while today is unwritten: one answer is a page. The invite
    // comes after (from first-steps, or here once today is written).
    return <Redirect href={!wroteToday ? "/(tabs)/today" : !inviteSeen ? "/invite" : "/(tabs)/home"} />;
  }

  const openAuth = (cta) => {
    track(EV.SIGNIN_STARTED, { cta, step: "hello" });
    if (cta === "create_account") track(EV.ONBOARDING_SIGNUP_OPENED);
    setAuthMode(cta === "log_in" ? "signIn" : "signUp");
    setAuthOpen(true);
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => openAuth("log_in")} hitSlop={10} accessibilityRole="button">
          <Text style={styles.login}>{t.obLogIn}</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.content, { justifyContent: "center" }]}>
        <View style={styles.center}>
          <Image source={require("../assets/icon.png")} style={styles.logo} />
          <Text style={styles.wordmark}>Futari</Text>
          <View style={styles.helloPages}>
            <View style={[styles.miniPage, { transform: [{ rotate: "-5deg" }] }]}>
              <View style={[styles.miniLine, { width: "70%" }]} />
              <View style={[styles.miniLine, { width: "50%" }]} />
            </View>
            <View style={styles.helloHeart}>
              <Heart size={18} color="#fff" fill="#fff" />
            </View>
            <View style={[styles.miniPage, { transform: [{ rotate: "5deg" }] }]}>
              <View style={[styles.miniLine, { width: "60%" }]} />
              <View style={[styles.miniLine, { width: "75%" }]} />
            </View>
          </View>
          <Text style={styles.title}>{t.obHelloTitle}</Text>
          <Text style={styles.body}>{t.obHelloBody}</Text>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <PrimaryButton label={t.obAccountCta} onPress={() => openAuth("create_account")} />
        <Text style={styles.note}>{t.obAccountNote}</Text>
        <TextButton label={`${t.plHubTitle} →`} onPress={() => router.push("/play")} />
      </View>

      {authOpen && <SignInSheet visible initialMode={authMode} onClose={() => setAuthOpen(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.paper },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", paddingHorizontal: 24, height: 36 },
  dots: { flexDirection: "row", gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "rgba(120,100,70,0.18)" },
  dotOn: { width: 18, backgroundColor: C.pinkDeep },
  dotDone: { backgroundColor: C.pinkDeep },
  login: { fontFamily: fonts.bodyBold, fontSize: 15, color: C.inkSoft },
  content: { flexGrow: 1, paddingHorizontal: 28, paddingTop: 20, paddingBottom: 24, maxWidth: 480, width: "100%", alignSelf: "center" },
  center: { alignItems: "center", gap: 14 },
  footer: { paddingHorizontal: 28, paddingTop: 8, gap: 4, maxWidth: 480, width: "100%", alignSelf: "center" },

  logo: { width: 52, height: 52, borderRadius: 14 },
  wordmark: { fontFamily: fonts.scriptBold, fontSize: 34, lineHeight: 50, paddingRight: 10, color: C.ink, marginTop: -6 },
  helloPages: { flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 14 },
  miniPage: { width: 92, height: 112, backgroundColor: C.card, borderRadius: 12, borderWidth: 1, borderColor: "rgba(120,100,70,0.12)", padding: 12, gap: 9, justifyContent: "center" },
  miniLine: { height: 6, borderRadius: 3, backgroundColor: C.paperDeep },
  helloHeart: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.pinkDeep, alignItems: "center", justifyContent: "center" },

  title: { fontFamily: fonts.scriptBold, fontSize: 36, lineHeight: 46, paddingTop: 4, paddingRight: 12, color: C.ink, textAlign: "center" },
  body: { fontFamily: fonts.bodyRegular, fontSize: 15.5, lineHeight: 24, color: C.inkSoft, textAlign: "center", maxWidth: 340 },
  bodyLeft: { fontFamily: fonts.bodyRegular, fontSize: 15, lineHeight: 23, color: C.inkSoft, textAlign: "center" },
  kicker: { fontFamily: fonts.bodyExtraBold, fontSize: 12.5, letterSpacing: 1.4, color: C.pinkText, marginTop: 12 },
  prompt: { fontFamily: fonts.scriptSemiBold, fontSize: 32, lineHeight: 44, paddingRight: 10, color: C.ink },
  promptTyping: { fontFamily: fonts.scriptSemiBold, fontSize: 24, lineHeight: 34, paddingRight: 10, color: C.ink },
  promptSmall: { fontFamily: fonts.scriptSemiBold, fontSize: 22, lineHeight: 32, paddingRight: 8, color: C.ink, marginTop: 6 },
  paper: { backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: "rgba(120,100,70,0.12)", paddingHorizontal: 16, paddingVertical: 12 },
  input: { minHeight: 110, fontFamily: fonts.bodyRegular, fontSize: 16.5, lineHeight: 25, color: C.ink, textAlignVertical: "top" },
  hint: { fontFamily: fonts.bodyRegular, fontSize: 14.5, lineHeight: 20, color: C.inkSoft },

  page: { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: "rgba(120,100,70,0.10)", borderLeftWidth: 4, paddingVertical: 14, paddingHorizontal: 16, gap: 6 },
  pageWho: { fontFamily: fonts.bodyExtraBold, fontSize: 13, letterSpacing: 0.6, color: C.inkSoft },
  pageText: { fontFamily: fonts.bodyRegular, fontSize: 15.5, lineHeight: 23, color: C.ink },
  sealedRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 },
  sealedText: { fontFamily: fonts.bodyItalic, fontSize: 15, color: C.inkSoft },

  bellCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: C.pink, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  banner: { flexDirection: "row", gap: 10, alignItems: "flex-start", backgroundColor: "rgba(255,255,255,0.92)", borderRadius: 18, padding: 12, width: "100%", maxWidth: 360, marginTop: 14, borderWidth: 1, borderColor: "rgba(120,100,70,0.08)" },
  bannerIcon: { width: 34, height: 34, borderRadius: 8 },
  bannerApp: { fontFamily: fonts.bodyBold, fontSize: 12, letterSpacing: 0.5, color: C.inkSoft },
  bannerTime: { fontFamily: fonts.bodyRegular, fontSize: 12, color: C.inkSoft },
  bannerTitle: { fontFamily: fonts.bodyExtraBold, fontSize: 15, color: C.ink, marginTop: 2 },
  bannerBody: { fontFamily: fonts.bodyRegular, fontSize: 14.5, lineHeight: 19, color: C.ink },

  primary: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: C.pinkDeep, borderRadius: 999, paddingVertical: 16 },
  primaryOff: { backgroundColor: "#E9DFD2" },
  primaryLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 16, color: "#fff" },
  textBtn: { alignItems: "center", paddingVertical: 12 },
  textBtnLabel: { fontFamily: fonts.bodyBold, fontSize: 15.5, color: C.inkSoft },
  srcGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "center", marginTop: 6 },
  srcChip: { paddingVertical: 13, paddingHorizontal: 18, borderRadius: 999, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.cardBorder },
  srcChipOn: { borderColor: C.pinkDeep, backgroundColor: "#FFF6F7" },
  srcLabel: { fontFamily: fonts.bodyBold, fontSize: 16, color: C.ink },
  note: { fontFamily: fonts.bodyRegular, fontSize: 13.5, color: C.inkSoft, textAlign: "center", paddingVertical: 8 },
});
