import { useState, useEffect, useCallback } from "react";
import { View, Text, TextInput, Pressable, StyleSheet, AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter, useFocusEffect } from "expo-router";
import { Heart, PenLine, Check, ChevronRight, MessageCircle } from "lucide-react-native";
import PaperBg from "../../components/PaperBg";
import KeyboardScrollView from "../../components/KeyboardScrollView";
import ModeToggle from "../../components/ModeToggle";
import SaveButton from "../../components/SaveButton";
import DateField from "../../components/DateField";
import HomePlayCard from "../../components/play/HomePlayCard";
import PartnerNowCard from "../../components/PartnerNowCard";
import PlaneInbox from "../../components/plane/PlaneInbox";
import { C, fonts, cardShadow } from "../../lib/theme";
import { useApp, fromIso } from "../../lib/appState";
import { promptFor, quizFor } from "../../lib/dailyContent";
import { useTutorialScrollProps } from "../../components/TutorialTarget";
import { track } from "../../lib/analytics";
import { EV } from "../../lib/events";
import { useCommentNotice } from "../../lib/comments";

export default function HomeScreen() {
  const router = useRouter();
  const { t, lang, today, todayIso, me, setMe, mode, api, isDemo, streak, pairToday, setPairToday, refreshPairToday, partnerName, myName, describeQuizChoice, showToast, getEntry } = useApp();
  const scrollProps = useTutorialScrollProps();
  const [startDateFormOpen, setStartDateFormOpen] = useState(false);
  const [draftStartDate, setDraftStartDate] = useState(me?.startDate || null);

  const [myGoal, setMyGoal] = useState("");
  const [myNext, setMyNext] = useState("");
  useEffect(() => {
    if (!me?.personalSpaceId) return;
    AsyncStorage.getItem(`futari_my_goal_${me.personalSpaceId}`).then((v) => setMyGoal(v || ""));
    AsyncStorage.getItem(`futari_my_next_${me.personalSpaceId}`).then((v) => setMyNext(v || ""));
  }, [me?.personalSpaceId]);

  const saveMyGoal = (text) => {
    setMyGoal(text);
    if (me?.personalSpaceId) AsyncStorage.setItem(`futari_my_goal_${me.personalSpaceId}`, text).catch(() => {});
  };
  const saveMyNext = (text) => {
    setMyNext(text);
    if (me?.personalSpaceId) AsyncStorage.setItem(`futari_my_next_${me.personalSpaceId}`, text).catch(() => {});
  };

  const todayEntry = getEntry(todayIso);
  // Saved pages are finished: the "write today's page" button goes quiet.
  const savedToday = !isDemo && !!(todayEntry.happy || todayEntry.mind || todayEntry.next || todayEntry.promptAnswer);
  const prompt = promptFor(t, mode, todayIso, todayEntry);
  const quizQ = quizFor(t, todayIso, pairToday?.mine);
  const showCouple = mode === "pair" && !!me?.pairId;
  const comment = useCommentNotice({ spaceId: me?.pairSpaceId, dateIso: todayIso, pairDay: pairToday });
  const daysTogether = me?.startDate ? Math.floor((today - fromIso(me.startDate)) / 86400000) : null;

  const myQuiz = pairToday?.mine?.quizChoice || null;
  const partnerQuiz = pairToday?.partner?.quizChoice || null;
  const myPromptAnswer = pairToday?.mine?.promptAnswer || "";
  const partnerPromptAnswer = pairToday?.partner?.promptAnswer || "";
  const showPromptAnswers = showCouple && !!pairToday?.revealed && (!!myPromptAnswer || !!partnerPromptAnswer);
  const renderChoice = describeQuizChoice;

  const answerQuiz = async (choice) => {
    if (!me?.pairSpaceId) return;
    setPairToday((prev) => ({
      mine: null,
      partner: null,
      wroteMine: false,
      wrotePartner: false,
      revealed: false,
      myReactions: [],
      myReply: null,
      partnerReactions: [],
      partnerReply: null,
      ...prev,
      mine: { ...(prev?.mine || {}), quizChoice: choice, quizQuestion: quizQ },
    }));
    try {
      // Pin the question text next to the answer so reopening this day from the
      // calendar always shows the question that was actually answered.
      await api.saveEntry(me.pairSpaceId, todayIso, { quizChoice: choice, quizQuestion: quizQ });
      track(EV.QUIZ_ANSWERED, { choice });
    } finally {
      refreshPairToday();
    }
  };

  const confirmStartDate = async () => {
    if (!draftStartDate) return;
    await api.saveStartDate(draftStartDate);
    setMe((prev) => (prev ? { ...prev, startDate: draftStartDate } : prev));
    setStartDateFormOpen(false);
    showToast(t.savedToast);
  };

  /* The couple's goal and next plan are written by either partner. Home
     re-reads them whenever it comes into view, when the app returns to the
     foreground, and every 20 seconds while it stays open — never while a field
     is being typed in, so a refresh can't swap the text under the cursor. */
  const refreshShared = useCallback(() => {
    if (!me?.pairId || TextInput.State?.currentlyFocusedInput?.()) return;
    // Today's pages and comments too, for the "a comment came in" banner.
    refreshPairToday?.().catch?.(() => {});
    api
      .getMe()
      .then((data) => {
        // Only touch state when something the partner can change did change,
        // so the 20-second check doesn't re-render (and re-sync the widget) for nothing.
        setMe((prev) => {
          if (!prev) return data;
          const same = ["sharedGoal", "nextPlan", "startDate", "pairId", "plan", "premiumActive"].every((k) => prev[k] === data[k]) &&
            prev.partner?.firstName === data.partner?.firstName;
          return same ? prev : data;
        });
      })
      .catch(() => {});
  }, [me?.pairId, api, setMe, refreshPairToday]);
  useFocusEffect(
    useCallback(() => {
      refreshShared();
      const timer = setInterval(() => {
        if (AppState.currentState === "active") refreshShared();
      }, 20000);
      const sub = AppState.addEventListener("change", (st) => st === "active" && refreshShared());
      return () => {
        clearInterval(timer);
        sub.remove();
      };
    }, [refreshShared])
  );

  const saveSharedGoal = async (text) => {
    await api.saveSharedGoal(text);
    setMe((prev) => (prev ? { ...prev, sharedGoal: text } : prev));
  };
  const saveNextPlan = async (text) => {
    await api.saveNextPlan(text);
    setMe((prev) => (prev ? { ...prev, nextPlan: text } : prev));
  };

  return (
    <PaperBg>
      <KeyboardScrollView {...scrollProps} contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={styles.headerRow}>
          <Text style={styles.h1}>{t.tabHome}</Text>
          <View style={styles.streakPill}>
            <Heart size={13} color={C.pinkText} fill={C.pinkText} />
            <Text style={styles.streakPillText}>
              {streak} {t.streak}
            </Text>
          </View>
        </View>

        <View style={styles.section}>
          <ModeToggle />
        </View>

        <View style={[styles.section, { gap: 14 }]}>
          {!!me && !me.pairId && (
            <Pressable onPress={() => router.push("/invite")} style={styles.inviteCard}>
              <View style={styles.inviteIcon}>
                <Heart size={16} color="#fff" fill="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.inviteTitle}>{t.homeInviteTitle}</Text>
                <Text style={styles.inviteBody}>{t.homeInviteBody}</Text>
              </View>
              <ChevronRight size={18} color={C.pinkText} />
            </Pressable>
          )}
          {showCouple && comment.unseen && (
            <Pressable onPress={() => comment.markSeen()} style={styles.commentBanner} accessibilityRole="button">
              <MessageCircle size={20} color="#fff" />
              <View style={{ flex: 1 }}>
                <Text style={styles.commentTitle}>{t.pgCommentArrived}</Text>
                <Text style={styles.commentAsk}>{t.pgCommentAsk}</Text>
              </View>
              <Text style={styles.commentSee}>{t.pgCommentSee}</Text>
            </Pressable>
          )}
          {showCouple && comment.visible && (
            <Pressable onPress={() => router.push("/(tabs)/today")} style={styles.commentCard} accessibilityRole="button">
              <Text style={styles.commentFrom}>{t.pgCommentFrom.replace("{n}", partnerName)}</Text>
              {!!pairToday?.partnerReply && <Text style={styles.commentText}>{pairToday.partnerReply}</Text>}
              {(pairToday?.partnerReactions || []).length > 0 && (
                <Text style={styles.commentText}>{(pairToday.partnerReactions || []).map((r) => ({ heart: "♥", smile: "☺", clover: "☘" }[r] || "♥")).join(" ")}</Text>
              )}
            </Pressable>
          )}
          <PartnerNowCard />
          <PlaneInbox />
          <HomePlayCard />

          <View style={styles.promptCard}>
            <Text style={styles.promptLabel}>{t.littlePrompt}</Text>
            <Text style={styles.promptText}>{prompt}</Text>
            {showPromptAnswers && (
              <View style={styles.promptAnswers}>
                {!!myPromptAnswer && (
                  <Text style={styles.promptAnswerLine}>
                    <Text style={styles.promptAnswerWho}>{myName}: </Text>
                    {myPromptAnswer}
                  </Text>
                )}
                {!!partnerPromptAnswer && (
                  <Text style={styles.promptAnswerLine}>
                    <Text style={styles.promptAnswerWho}>{partnerName}: </Text>
                    {partnerPromptAnswer}
                  </Text>
                )}
              </View>
            )}
            <View style={{ marginTop: 14 }}>
              <SaveButton
                onPress={() => router.push("/(tabs)/today")}
                disabled={savedToday}
                label={savedToday ? t.pgHomeWritten : t.homeWriteCta}
                icon={savedToday ? <Check size={16} color={C.inkSoft} /> : <PenLine size={16} color="#fff" />}
              />
            </View>
          </View>

          {showCouple && (
            <View style={styles.togetherCard}>
              <Pressable style={styles.editBtn} onPress={() => setStartDateFormOpen((o) => !o)}>
                <PenLine size={14} color={C.pinkText} />
              </Pressable>
              <Text style={styles.togetherLabel}>{t.homeTogetherLabel}</Text>
              {daysTogether !== null ? (
                <>
                  <Text style={styles.togetherNumber}>{daysTogether}</Text>
                  <Text style={styles.togetherSince}>
                    {t.homeSinceLabel.replace("{d}", new Date(me.startDate + "T00:00:00").toLocaleDateString(lang))}
                  </Text>
                </>
              ) : (
                <Pressable style={styles.setDateBtn} onPress={() => setStartDateFormOpen(true)}>
                  <Text style={styles.setDateLabel}>{t.homeSetStartDate}</Text>
                </Pressable>
              )}

              {startDateFormOpen && (
                <View style={styles.startDateForm}>
                  <DateField value={draftStartDate} onChange={setDraftStartDate} placeholder={t.homeSetStartDate} maximumDate={today} />
                  <View style={{ marginTop: 10 }}>
                    <SaveButton onPress={confirmStartDate} disabled={!draftStartDate} label={t.save} icon={<Check size={16} color="#fff" />} />
                  </View>
                </View>
              )}
            </View>
          )}

          {showCouple && (
            <View style={styles.quizCard}>
              <Text style={styles.quizQ}>{quizQ}</Text>
              <View style={styles.quizRow}>
                {["me", "partner"].map((choice) => {
                  const sel = myQuiz === choice;
                  return (
                    <Pressable key={choice} onPress={() => answerQuiz(choice)} style={[styles.quizBtn, sel && styles.quizBtnSel]}>
                      <Text style={[styles.quizBtnLabel, { color: sel ? "#fff" : C.ink }]}>
                        {choice === "me" ? myName : partnerName}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <View style={{ gap: 3 }}>
                <Text style={styles.quizAnswer}>
                  {myName}: {renderChoice(myQuiz, true)}
                </Text>
                <Text style={styles.quizAnswer}>
                  {partnerName}: {renderChoice(partnerQuiz, false)}
                </Text>
              </View>
            </View>
          )}

          {showCouple && (
            <>
              <View style={styles.textCard}>
                <Text style={styles.textCardLabel}>{t.homeGoalLabel}</Text>
                <TextInput
                  key={"goal-" + me.pairId + "-" + (me.sharedGoal || "")}
                  defaultValue={me.sharedGoal || ""}
                  onBlur={(ev) => {
                    if (ev.nativeEvent.text !== (me.sharedGoal || "")) saveSharedGoal(ev.nativeEvent.text);
                  }}
                  placeholder={t.homeGoalPh}
                  placeholderTextColor="#B3A794"
                  multiline
                  style={styles.textarea}
                />
              </View>
              <View style={styles.textCard}>
                <Text style={styles.textCardLabel}>{t.homePlanLabel}</Text>
                <TextInput
                  key={"plan-" + me.pairId + "-" + (me.nextPlan || "")}
                  defaultValue={me.nextPlan || ""}
                  onBlur={(ev) => {
                    if (ev.nativeEvent.text !== (me.nextPlan || "")) saveNextPlan(ev.nativeEvent.text);
                  }}
                  placeholder={t.homePlanPh}
                  placeholderTextColor="#B3A794"
                  multiline
                  style={styles.textarea}
                />
              </View>
            </>
          )}

          {mode === "personal" && (
            <>
              <View style={styles.textCard}>
                <Text style={styles.textCardLabel}>{t.homeMyGoalLabel}</Text>
                <TextInput
                  key={"my-goal-" + (me?.personalSpaceId || "")}
                  defaultValue={myGoal}
                  onBlur={(ev) => {
                    if (ev.nativeEvent.text !== myGoal) saveMyGoal(ev.nativeEvent.text);
                  }}
                  placeholder={t.homeMyGoalPh}
                  placeholderTextColor="#B3A794"
                  multiline
                  style={styles.textarea}
                />
              </View>
              <View style={styles.textCard}>
                <Text style={styles.textCardLabel}>{t.homeMyNextLabel}</Text>
                <TextInput
                  key={"my-next-" + (me?.personalSpaceId || "")}
                  defaultValue={myNext}
                  onBlur={(ev) => {
                    if (ev.nativeEvent.text !== myNext) saveMyNext(ev.nativeEvent.text);
                  }}
                  placeholder={t.homeMyNextPh}
                  placeholderTextColor="#B3A794"
                  multiline
                  style={styles.textarea}
                />
              </View>
            </>
          )}

        </View>
      </KeyboardScrollView>
    </PaperBg>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, paddingTop: 18, paddingBottom: 6 },
  streakPill: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: C.pink, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 11 },
  streakPillText: { fontFamily: fonts.bodyExtraBold, fontSize: 13.5, color: C.pinkText },
  inviteCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: C.pink, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16 },
  inviteIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: C.pinkDeep, alignItems: "center", justifyContent: "center" },
  inviteTitle: { fontFamily: fonts.bodyExtraBold, fontSize: 15.5, color: C.ink },
  inviteBody: { fontFamily: fonts.bodyRegular, fontSize: 13.5, lineHeight: 18, color: C.inkSoft, marginTop: 1 },
  h1: { fontFamily: fonts.scriptSemiBold, fontSize: 34, lineHeight: 50, paddingVertical: 4, paddingRight: 10, color: C.ink },
  section: { paddingHorizontal: 18, paddingTop: 10 },
  togetherCard: {
    position: "relative",
    alignItems: "center",
    backgroundColor: C.pink,
    borderRadius: 24,
    paddingVertical: 26,
    paddingHorizontal: 20,
    ...cardShadow,
  },
  editBtn: { position: "absolute", top: 12, right: 12, backgroundColor: "rgba(255,255,255,0.6)", borderRadius: 999, width: 30, height: 30, alignItems: "center", justifyContent: "center" },
  togetherLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 12.5, letterSpacing: 1.5, color: C.pinkText, textTransform: "uppercase", marginBottom: 6 },
  togetherNumber: { fontFamily: fonts.scriptBold, fontSize: 56, color: C.ink, lineHeight: 84, paddingVertical: 4, paddingRight: 14 },
  togetherSince: { fontFamily: fonts.bodyRegular, fontSize: 14, color: C.inkSoft, marginTop: 6 },
  setDateBtn: { marginTop: 6, backgroundColor: C.pinkDeep, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 18 },
  setDateLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 15, color: "#fff" },
  startDateForm: { marginTop: 16, backgroundColor: "#fff", borderRadius: 16, padding: 12, width: "100%" },
  quizCard: { backgroundColor: C.pink, borderRadius: 20, padding: 18 },
  quizQ: { fontFamily: fonts.scriptSemiBold, fontSize: 21, color: C.ink, lineHeight: 32, paddingVertical: 3, paddingRight: 6, marginBottom: 10 },
  quizRow: { flexDirection: "row", gap: 8, marginBottom: 10 },
  quizBtn: { flex: 1, borderRadius: 999, paddingVertical: 9, alignItems: "center", backgroundColor: "#fff" },
  quizBtnSel: { backgroundColor: C.pinkDeep },
  quizBtnLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 14 },
  quizAnswer: { fontFamily: fonts.bodyRegular, fontSize: 13.5, color: "#A9798C" },
  textCard: { backgroundColor: C.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: C.cardBorder },
  textCardLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 12, letterSpacing: 1.2, color: C.inkSoft, marginBottom: 8 },
  textarea: { minHeight: 44, backgroundColor: C.paper, borderRadius: 10, padding: 11, fontFamily: fonts.bodyRegular, fontSize: 14.5, color: C.ink, textAlignVertical: "top" },
  commentBanner: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: C.pinkDeep, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 16 },
  commentTitle: { fontFamily: fonts.bodyExtraBold, fontSize: 16, color: "#fff" },
  commentAsk: { fontFamily: fonts.bodyRegular, fontSize: 14.5, color: "#fff" },
  commentSee: { fontFamily: fonts.bodyExtraBold, fontSize: 15, color: C.pinkDeep, backgroundColor: "#fff", borderRadius: 999, paddingVertical: 7, paddingHorizontal: 14, overflow: "hidden" },
  commentCard: { backgroundColor: C.pink, borderRadius: 18, padding: 16, gap: 6 },
  commentFrom: { fontFamily: fonts.bodyExtraBold, fontSize: 14, color: C.pinkText },
  commentText: { fontFamily: fonts.bodyRegular, fontSize: 16, lineHeight: 23, color: C.ink },
  promptCard: { backgroundColor: C.card, borderRadius: 18, padding: 18, borderWidth: 1, borderColor: C.cardBorder },
  promptLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 12, letterSpacing: 1.2, color: C.pinkText, marginBottom: 4 },
  promptText: { fontFamily: fonts.scriptSemiBold, fontSize: 24, color: C.ink, lineHeight: 36, paddingVertical: 3, paddingRight: 7 },
  promptAnswers: { marginTop: 12, gap: 6 },
  promptAnswerLine: { fontFamily: fonts.bodyRegular, fontSize: 14.5, color: C.ink, lineHeight: 19 },
  promptAnswerWho: { fontFamily: fonts.bodyExtraBold, fontSize: 14.5, color: C.inkSoft },
});
